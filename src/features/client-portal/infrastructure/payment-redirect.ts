const fieldNames = ['Ds_SignatureVersion', 'Ds_MerchantParameters', 'Ds_Signature'] as const
type FieldName = (typeof fieldNames)[number]

export type PaymentRedirectForm = {
  endpoint: string
  fields: Record<FieldName, string>
}

export class PaymentLinkError extends Error {
  readonly reason: 'unavailable' | 'check-status'

  constructor(message: string, reason: PaymentLinkError['reason']) {
    super(message)
    this.reason = reason
  }
}

export async function loadPaymentRedirectForm(token: string, kind?: 'transport') {
  if (!/^[0-9a-f-]{36}$/i.test(token))
    throw new PaymentLinkError('Enlace de pago no válido.', 'unavailable')
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  if (!supabaseUrl) throw new Error('El servicio de pago no está disponible.')

  const url = new URL('/functions/v1/payment-redirect', supabaseUrl)
  url.searchParams.set('token', token)
  url.searchParams.set('format', 'json')
  if (kind) url.searchParams.set('kind', kind)

  let response: Response
  try {
    response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(12_000) })
  } catch {
    throw new Error(
      'No se pudo conectar con el servicio de pago. Comprueba tu conexión y reintenta.',
    )
  }
  if (response.status === 410)
    throw new PaymentLinkError(
      'Este enlace ya no está disponible. Consulta el estado de tu reserva.',
      'unavailable',
    )
  if (response.status === 409)
    throw new PaymentLinkError(
      'Consulta el estado de la reserva antes de volver a pagar.',
      'check-status',
    )
  if (!response.ok) throw new Error('El servicio de pago no está disponible. Inténtalo más tarde.')

  const invalidForm = 'La pasarela no ha devuelto un formulario válido.'
  const form: unknown = await response.json().catch(() => null)
  if (typeof form !== 'object' || form === null || !('endpoint' in form) || !('fields' in form))
    throw new Error(invalidForm)
  const endpoint = typeof form.endpoint === 'string' ? parseEndpoint(form.endpoint) : null
  const fields = form.fields
  if (
    !endpoint ||
    endpoint.protocol !== 'https:' ||
    endpoint.username ||
    endpoint.password ||
    typeof fields !== 'object' ||
    fields === null ||
    !fieldNames.every((name) => {
      const field = (fields as Record<string, unknown>)[name]
      return typeof field === 'string' && field.trim() !== ''
    })
  )
    throw new Error(invalidForm)

  const signedFields = fields as Record<FieldName, string>
  return {
    endpoint: endpoint.href,
    fields: {
      Ds_SignatureVersion: signedFields.Ds_SignatureVersion,
      Ds_MerchantParameters: signedFields.Ds_MerchantParameters,
      Ds_Signature: signedFields.Ds_Signature,
    },
  }
}

function parseEndpoint(value: string) {
  try {
    return new URL(value)
  } catch {
    return null
  }
}
