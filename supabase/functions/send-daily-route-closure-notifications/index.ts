import { EmailError, isEmailConfigured, isValidEmail, sendEmail } from '../_shared/resend.ts'
import { routeClosureEmail } from '../_shared/route-closure-template.ts'
import { corsHeaders, json, requireAdmin, rest } from '../_shared/supabase.ts'

type Notification = {
  id: string
  daily_route_id: string
  recipient: string
  recipient_name: string
}
type DailyRoute = {
  service_date: string
  route_templates: { name: string } | null
  daily_route_stops: Array<{ locality: string; sequence: number; client_visible: boolean }>
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Método no permitido.' }, 405)
  try {
    await requireAdmin(request)
    const body = (await request.json()) as { routeId?: string }
    const result = await dispatch(body.routeId)
    return json(result)
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : 'No se han podido enviar los avisos.' },
      500,
    )
  }
})

async function dispatch(routeId?: string) {
  const response = await rest('rpc/claim_daily_route_closure_notifications', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ p_daily_route_id: routeId ?? null }),
  })
  const notifications = (await response.json()) as Notification[]
  let sent = 0
  const failedRecipients: Array<{ name: string; email: string }> = []
  for (const notification of notifications) {
    try {
      const route = await loadRoute(notification.daily_route_id)
      const messageId = await send(notification, route)
      await update(notification.id, {
        status: 'enviada',
        provider_message_id: messageId,
        sent_at: new Date().toISOString(),
        processing_started_at: null,
      })
      sent++
    } catch (error) {
      await update(notification.id, {
        status: 'fallida',
        error_message: safeMessage(error),
        processing_started_at: null,
      })
      failedRecipients.push({ name: notification.recipient_name, email: notification.recipient })
    }
  }
  return { sent, failedRecipients }
}

async function loadRoute(routeId: string) {
  const response = await rest(
    `daily_routes?id=eq.${encodeURIComponent(routeId)}&select=service_date,route_templates(name),daily_route_stops(locality,sequence,client_visible)&daily_route_stops.client_visible=eq.true`,
  )
  const [route] = (await response.json()) as DailyRoute[]
  if (!route) throw new Error('No se ha encontrado la ruta cerrada.')
  return route
}

function send(notification: Notification, route: DailyRoute) {
  if (!isEmailConfigured())
    throw new EmailError('El envío de emails todavía no está configurado.', true)
  if (!isValidEmail(notification.recipient))
    throw new Error('El email del destinatario no es válido.')
  const appUrl = Deno.env.get('PUBLIC_APP_URL')?.replace(/\/$/, '')
  const email = routeClosureEmail({
    name: notification.recipient_name,
    date: new Date(`${route.service_date}T12:00:00Z`).toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }),
    routeName: route.route_templates?.name ?? 'Ruta',
    stops: route.daily_route_stops
      .filter((stop) => stop.client_visible === true)
      .toSorted((left, right) => left.sequence - right.sequence)
      .map((stop) => stop.locality),
    portalUrl: appUrl ? `${appUrl}/mis-transportes` : null,
  })
  return sendEmail({
    to: notification.recipient.trim(),
    ...email,
    idempotencyKey: `route-closure/${notification.id}`,
  })
}

async function update(notificationId: string, values: Record<string, unknown>) {
  await rest(`daily_route_closure_notifications?id=eq.${encodeURIComponent(notificationId)}`, {
    method: 'PATCH',
    body: JSON.stringify(values),
  })
}

function safeMessage(error: unknown) {
  return error instanceof Error
    ? error.message.slice(0, 500)
    : 'Error desconocido al enviar el email.'
}
