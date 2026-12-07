import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadPaymentRedirectForm } from './payment-redirect'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

const fields = {
  Ds_SignatureVersion: 'HMAC_SHA512_V2',
  Ds_MerchantParameters: 'parameters',
  Ds_Signature: 'sig',
}
const token = '123e4567-e89b-12d3-a456-426614174000'

describe('loadPaymentRedirectForm', () => {
  it('requests the signed payment fields as JSON', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://supabase.example')
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          endpoint: 'https://gateway.example/pay',
          fields,
        }),
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadPaymentRedirectForm(token)).resolves.toEqual({
      endpoint: 'https://gateway.example/pay',
      fields,
    })
    const call = fetchMock.mock.calls.at(0)
    if (!call) throw new Error('No se ha realizado la petición.')
    const url = new URL(call[0] as URL)
    expect(url.pathname).toBe('/functions/v1/payment-redirect')
    expect(url.searchParams.get('format')).toBe('json')
  })

  it('preserves the transport payment kind', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://supabase.example')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ endpoint: 'https://gateway.example/pay', fields })),
      )
    vi.stubGlobal('fetch', fetchMock)

    await loadPaymentRedirectForm(token, 'transport')

    const call = fetchMock.mock.calls.at(0)
    if (!call) throw new Error('No se ha realizado la petición.')
    expect(new URL(call[0] as URL).searchParams.get('kind')).toBe('transport')
  })

  it('rejects broken gateway responses instead of submitting a blank form', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://supabase.example')
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('<!doctype html>'))
      .mockResolvedValueOnce(Response.json({ endpoint: 'https://gateway.example/pay', fields: {} }))
      .mockResolvedValueOnce(Response.json({ endpoint: 'http://gateway.example/pay', fields }))
    vi.stubGlobal('fetch', fetchMock)

    for (let index = 0; index < 3; index++)
      await expect(loadPaymentRedirectForm(token)).rejects.toThrow('formulario válido')
  })

  it('preserves the distinction between expiry, payment status and network failure', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://supabase.example')
    vi.stubGlobal(
      'fetch',
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response('', { status: 410 }))
        .mockResolvedValueOnce(new Response('', { status: 409 }))
        .mockRejectedValueOnce(new TypeError('NetworkError')),
    )
    await expect(loadPaymentRedirectForm(token)).rejects.toThrow('ya no está disponible')
    await expect(loadPaymentRedirectForm(token)).rejects.toThrow('antes de volver a pagar')
    await expect(loadPaymentRedirectForm(token)).rejects.toThrow('Comprueba tu conexión')
  })

  it('rejects malformed tokens without making a request', async () => {
    const fetchMock = vi.fn<typeof fetch>()
    vi.stubGlobal('fetch', fetchMock)

    await expect(loadPaymentRedirectForm('invalid')).rejects.toThrow('Enlace de pago no válido.')
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
