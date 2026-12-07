import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = (request: Request) => Promise<Response>
const origin = 'https://data.example'
const app = 'https://app.example'
const token = '123e4567-e89b-12d3-a456-426614174000'
const order = '123456ABCDEF'
const activePayment = {
  id: token,
  payment_merchant_order: order,
  amount_cents: 2599,
  status: 'pago_pendiente',
  payment_attempt_status: 'started',
  paid_at: null,
  payment_expires_at: '2099-01-01',
}
const settings: Record<string, string> = {
  PUBLIC_APP_URL: app,
  SUPABASE_URL: origin,
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
  CAIXABANK_CYBERPAC_MERCHANT_CODE: '123456789',
  CAIXABANK_CYBERPAC_TERMINAL: '1',
  CAIXABANK_CYBERPAC_SECRET: 'test-key',
  CAIXABANK_CYBERPAC_ENDPOINT: 'https://bank.example/pay',
}
const fetchMock = vi.fn<typeof fetch>()
let handler: Handler

beforeEach(() => {
  vi.resetModules()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => settings[name] },
    serve: (callback: Handler) => {
      handler = callback
    },
  })
})

afterEach(() => vi.unstubAllGlobals())

function redirectRequest(query: string) {
  return new Request(
    `${origin}/functions/v1/payment-redirect?token=${token}&kind=transport${query}`,
  )
}

async function prepareReusedAttempt(status: string) {
  await import('../transport-payment/index.ts')
  fetchMock
    .mockResolvedValueOnce(Response.json({ id: 'test-user' }))
    .mockResolvedValueOnce(
      Response.json([
        {
          public_token: token,
          merchant_order: order,
          expires_at: '2099-01-01',
          reused_existing_attempt: true,
        },
      ]),
    )
    .mockResolvedValueOnce(Response.json([{ payment_attempt_status: status, paid_at: null }]))
  return handler(
    new Request(`${origin}/functions/v1/transport-payment`, {
      method: 'POST',
      headers: { authorization: 'Bearer test-auth' },
      body: JSON.stringify({ requestId: token }),
    }),
  )
}

describe('payment link', () => {
  it('redirects old transport links to the app without reading records or issuing a payment form', async () => {
    await import('../payment-redirect/index.ts')
    const response = await handler(redirectRequest(''))
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(`${app}/pagar?token=${token}&kind=transport`)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns an uncached signed form for an open attempt without calling the bank', async () => {
    await import('../payment-redirect/index.ts')
    fetchMock.mockResolvedValueOnce(Response.json([activePayment]))
    const response = await handler(redirectRequest('&format=json'))
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    const form = await response.json()
    const parameters = JSON.parse(
      Buffer.from(form.fields.Ds_MerchantParameters, 'base64url').toString(),
    )
    expect(parameters.DS_MERCHANT_ORDER).toBe(order)
    expect(parameters.DS_MERCHANT_AMOUNT).toBe('2599')
    expect(form.endpoint).toBe(settings.CAIXABANK_CYBERPAC_ENDPOINT)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/rest/v1/transport_requests?')
  })

  it('does not make a form available after bank confirmation or while in review', async () => {
    await import('../payment-redirect/index.ts')
    fetchMock
      .mockResolvedValueOnce(
        Response.json([{ ...activePayment, payment_attempt_status: 'confirmation_pending' }]),
      )
      .mockResolvedValueOnce(Response.json([{ ...activePayment, paid_at: '2026-12-07' }]))
    for (let index = 0; index < 2; index++) {
      const response = await handler(redirectRequest('&format=json'))
      expect(response.status).toBe(409)
      expect(response.headers.get('access-control-allow-origin')).toBe('*')
    }
  })

  it('turns an upstream error into a readable browser response', async () => {
    await import('../payment-redirect/index.ts')
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      fetchMock.mockResolvedValueOnce(new Response('', { status: 502 }))
      const response = await handler(redirectRequest('&format=json'))
      expect(response.status).toBe(503)
      expect(response.headers.get('access-control-allow-origin')).toBe('*')
    } finally {
      logger.mockRestore()
    }
  })

  it('reopens the same started attempt and keeps uncertain bank states blocked', async () => {
    const started = await prepareReusedAttempt('started')
    expect(started.status).toBe(200)
    expect((await started.json()).paymentUrl).toContain(`token=${token}&kind=transport`)
    expect(fetchMock.mock.calls[2]?.[0]).toContain(`payment_merchant_order=eq.${order}`)

    fetchMock.mockReset()
    // Re-import after clearing the registry to register its handler again.
    vi.resetModules()
    const pending = await prepareReusedAttempt('confirmation_pending')
    expect(pending.status).toBe(409)
  })
})
