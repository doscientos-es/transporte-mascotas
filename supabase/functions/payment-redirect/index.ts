import { cyberpacSignature, encodeMerchantParameters } from '../_shared/cyberpac.ts'
import { corsHeaders, rest } from '../_shared/supabase.ts'

type Payment = {
  merchant_order: string
  amount_cents: number
  status: string
  expires_at: string
  invoice_id: string
}
type Invoice = { status: string; concept: string }
type TransportRequest = {
  id: string
  payment_merchant_order: string
  amount_cents: number
  status: string
  payment_expires_at: string
  paid_at: string | null
  payment_attempt_status: string
}
type PaymentForm = {
  endpoint: string
  fields: Record<string, string>
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'GET') return new Response('Método no permitido.', { status: 405 })
  try {
    const url = new URL(request.url)
    const token = url.searchParams.get('token')
    const kind = url.searchParams.get('kind')
    const jsonFormat = url.searchParams.get('format') === 'json'
    if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return page('Enlace de pago no válido.', 400)
    if (kind !== null && kind !== 'transport') return page('Enlace de pago no válido.', 400)
    if (!jsonFormat) return paymentLaunchRedirect(token, kind)
    if (kind === 'transport') return await transportPaymentPage(token)
    const paymentResponse = await rest(
      `invoice_payments?public_token=eq.${encodeURIComponent(token)}&select=merchant_order,amount_cents,status,expires_at,invoice_id`,
    )
    const [payment] = (await paymentResponse.json()) as Payment[]
    if (!payment || payment.status !== 'pendiente' || new Date(payment.expires_at) <= new Date())
      return page('Este enlace de pago ya no está disponible.', 410)
    const invoiceResponse = await rest(
      `invoice_drafts?id=eq.${encodeURIComponent(payment.invoice_id)}&select=status,concept`,
    )
    const [invoice] = (await invoiceResponse.json()) as Invoice[]
    if (!invoice || invoice.status !== 'solicitud_pago')
      return page('Esta solicitud de pago ya no está disponible.', 409)
    const config = configuration()
    const parameters = encodeMerchantParameters({
      DS_MERCHANT_AMOUNT: String(payment.amount_cents),
      DS_MERCHANT_ORDER: payment.merchant_order,
      DS_MERCHANT_MERCHANTCODE: config.merchantCode,
      DS_MERCHANT_CURRENCY: config.currency,
      DS_MERCHANT_TRANSACTIONTYPE: config.transactionType,
      DS_MERCHANT_TERMINAL: config.terminal,
      DS_MERCHANT_MERCHANTURL: `${config.supabaseUrl}/functions/v1/caixabank-webhook`,
      DS_MERCHANT_URLOK: `${config.publicAppUrl}/?payment=ok&invoice=${encodeURIComponent(payment.invoice_id)}`,
      DS_MERCHANT_URLKO: `${config.publicAppUrl}/?payment=ko&invoice=${encodeURIComponent(payment.invoice_id)}`,
      DS_MERCHANT_PRODUCTDESCRIPTION: invoice.concept.slice(0, 125),
      ...(config.payMethods ? { DS_MERCHANT_PAYMETHODS: config.payMethods } : {}),
    })
    const signature = await cyberpacSignature(
      payment.merchant_order,
      parameters,
      config.secret,
      config.signatureVersion,
    )
    const paymentForm = createPaymentForm(
      config.endpoint,
      config.signatureVersion,
      parameters,
      signature,
    )
    return paymentFormResponse(paymentForm)
  } catch (error) {
    console.error(
      'Cyberpac payment redirect failed',
      error instanceof Error ? error.message : error,
    )
    return page('No se ha podido abrir el pago.', 503)
  }
})

async function transportPaymentPage(token: string) {
  const response = await rest(
    `transport_requests?payment_public_token=eq.${encodeURIComponent(token)}&select=id,payment_merchant_order,amount_cents,status,payment_expires_at,paid_at,payment_attempt_status`,
  )
  const [payment] = (await response.json()) as TransportRequest[]
  if (
    !payment ||
    payment.status !== 'pago_pendiente' ||
    !payment.payment_merchant_order ||
    !Number.isSafeInteger(payment.amount_cents) ||
    payment.amount_cents <= 0 ||
    !(Date.parse(payment.payment_expires_at) > Date.now())
  )
    return page('Este enlace de pago ya no está disponible.', 410)
  if (payment.paid_at || payment.payment_attempt_status !== 'started')
    return page('El estado del pago ha cambiado. Consulta la reserva antes de volver a pagar.', 409)
  const config = configuration()
  const parameters = encodeMerchantParameters({
    DS_MERCHANT_AMOUNT: String(payment.amount_cents),
    DS_MERCHANT_ORDER: payment.payment_merchant_order,
    DS_MERCHANT_MERCHANTCODE: config.merchantCode,
    DS_MERCHANT_CURRENCY: config.currency,
    DS_MERCHANT_TRANSACTIONTYPE: config.transactionType,
    DS_MERCHANT_TERMINAL: config.terminal,
    DS_MERCHANT_MERCHANTURL: `${config.supabaseUrl}/functions/v1/caixabank-webhook`,
    DS_MERCHANT_URLOK: `${config.publicAppUrl}/?payment=ok&request=${encodeURIComponent(payment.id)}`,
    DS_MERCHANT_URLKO: `${config.publicAppUrl}/?payment=ko&request=${encodeURIComponent(payment.id)}`,
    DS_MERCHANT_PRODUCTDESCRIPTION: 'Transporte de mascotas',
    ...(config.payMethods ? { DS_MERCHANT_PAYMETHODS: config.payMethods } : {}),
  })
  const signature = await cyberpacSignature(
    payment.payment_merchant_order,
    parameters,
    config.secret,
    config.signatureVersion,
  )
  const paymentForm = createPaymentForm(
    config.endpoint,
    config.signatureVersion,
    parameters,
    signature,
  )
  return paymentFormResponse(paymentForm)
}

function paymentLaunchRedirect(token: string, kind: string | null) {
  const publicAppUrl = Deno.env.get('PUBLIC_APP_URL')?.replace(/\/$/, '')
  if (!publicAppUrl) return page('El servicio de pago no está disponible.', 503)
  const paymentPage = new URL('/pagar', publicAppUrl)
  paymentPage.searchParams.set('token', token)
  if (kind === 'transport') paymentPage.searchParams.set('kind', kind)
  return new Response(null, {
    status: 302,
    headers: { Location: paymentPage.toString(), 'Cache-Control': 'no-store' },
  })
}

function configuration() {
  const merchantCode = Deno.env.get('CAIXABANK_CYBERPAC_MERCHANT_CODE')
  const terminal = Deno.env.get('CAIXABANK_CYBERPAC_TERMINAL')
  const secret = Deno.env.get('CAIXABANK_CYBERPAC_SECRET')
  const publicAppUrl = Deno.env.get('PUBLIC_APP_URL')?.replace(/\/$/, '')
  const endpoint = Deno.env.get('CAIXABANK_CYBERPAC_ENDPOINT')
  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.replace(/\/$/, '')
  const currency = Deno.env.get('CAIXABANK_CYBERPAC_CURRENCY') || '978'
  const transactionType = Deno.env.get('CAIXABANK_CYBERPAC_TRANSACTION_TYPE') || '0'
  const signatureVersion = Deno.env.get('CAIXABANK_CYBERPAC_SIGNATURE_VERSION') || 'HMAC_SHA512_V2'
  const payMethods = Deno.env.get('CAIXABANK_CYBERPAC_PAYMETHODS')?.trim()
  if (!merchantCode || !terminal || !secret || !publicAppUrl || !endpoint || !supabaseUrl)
    throw new Error('La pasarela de CaixaBank todavía no está configurada.')
  if (signatureVersion !== 'HMAC_SHA256_V1' && signatureVersion !== 'HMAC_SHA512_V2')
    throw new Error('La versión de firma Cyberpac no es válida.')
  return {
    merchantCode,
    terminal,
    secret,
    publicAppUrl,
    endpoint,
    supabaseUrl,
    currency,
    transactionType,
    signatureVersion,
    payMethods,
  }
}

function createPaymentForm(
  endpoint: string,
  signatureVersion: string,
  parameters: string,
  signature: string,
): PaymentForm {
  return {
    endpoint,
    fields: {
      Ds_SignatureVersion: signatureVersion,
      Ds_MerchantParameters: parameters,
      Ds_Signature: signature,
    },
  }
}

function paymentFormResponse(form: PaymentForm) {
  return new Response(JSON.stringify(form), {
    headers: {
      ...corsHeaders,
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function page(message: string, status: number) {
  return new Response(message, {
    status,
    headers: {
      ...corsHeaders,
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}
