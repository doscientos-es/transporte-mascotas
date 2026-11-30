import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const edge = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  rest: vi.fn(),
  sendEmail: vi.fn(),
}))

vi.mock('../_shared/supabase.ts', () => ({
  corsHeaders: {},
  json: (body: unknown, status = 200) => Response.json(body, { status }),
  requireAdmin: edge.requireAdmin,
  rest: edge.rest,
}))

vi.mock('../_shared/resend.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../_shared/resend.ts')>()),
  isEmailConfigured: () => true,
  sendEmail: edge.sendEmail,
}))

let handler: ((request: Request) => Promise<Response>) | undefined

beforeEach(async () => {
  vi.resetAllMocks()
  vi.resetModules()
  vi.stubGlobal('Deno', {
    serve: (serve: (request: Request) => Promise<Response>) => {
      handler = serve
    },
    env: { get: () => undefined },
  })
  await import('./index.ts')
})

afterEach(() => vi.unstubAllGlobals())

describe('customer route closure notifications', () => {
  it('does not claim queued work or send email before admin authentication', async () => {
    edge.requireAdmin.mockRejectedValue(new Error('No autenticado.'))
    if (!handler) throw new Error('Expected deployed Edge handler')
    const response = await handler(
      new Request('https://example.invalid', {
        method: 'POST',
        body: JSON.stringify({ routeId: 'route' }),
      }),
    )
    expect(response.ok).toBe(false)
    expect(edge.rest).not.toHaveBeenCalled()
    expect(edge.sendEmail).not.toHaveBeenCalled()
  })

  it('queries and renders public stops only while preserving the admin check', async () => {
    edge.requireAdmin.mockResolvedValue(undefined)
    edge.rest
      .mockResolvedValueOnce(
        Response.json([
          {
            id: 'notification',
            daily_route_id: 'route',
            recipient: 'fixture@example.com',
            recipient_name: 'Cliente',
          },
        ]),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            service_date: '2026-12-02',
            route_templates: { name: 'Ruta' },
            daily_route_stops: [
              { locality: 'Sevilla', sequence: 3, client_visible: true },
              { locality: 'Parada interna', sequence: 2, client_visible: false },
              { locality: 'Madrid', sequence: 1, client_visible: true },
              { locality: 'Sin visibilidad definida', sequence: 4 },
            ],
          },
        ]),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
    edge.sendEmail.mockResolvedValue('fake-message')
    if (!handler) throw new Error('Expected deployed Edge handler')

    const request = new Request('https://example.invalid', {
      method: 'POST',
      body: JSON.stringify({ routeId: 'route' }),
    })
    const response = await handler(request)
    expect(response.status).toBe(200)
    const result = await response.json()
    const dispatchUpdate = edge.rest.mock.calls[2]?.[1]?.body
    expect(result, dispatchUpdate).toEqual({ sent: 1, failedRecipients: [] })
    expect(edge.requireAdmin).toHaveBeenCalledWith(request)
    expect(edge.rest).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('daily_route_stops.client_visible=eq.true'),
    )
    const email = edge.sendEmail.mock.calls[0]?.[0]
    expect(email.text).toMatch(/1\. Madrid\n2\. Sevilla/)
    expect(email.html).toMatch(/Madrid.*Sevilla/s)
    expect(`${email.text}${email.html}`).not.toMatch(/Parada interna|Sin visibilidad definida/)
  })
})
