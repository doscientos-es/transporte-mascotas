import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import type { TransportRequest } from '@/shared/types'

import { PaymentSuccessPanel } from './payment-success-panel'

describe('payment success notice', () => {
  const request: TransportRequest = {
    id: 'request',
    requesterId: 'client',
    contactName: 'Ana',
    contactPhone: '600000000',
    contactEmail: 'ana@example.test',
    senderNif: '',
    senderAddress: '',
    senderPostalCode: '',
    senderCity: '',
    senderProvince: '',
    recipientName: '',
    recipientNif: '',
    recipientPhone: '',
    recipientEmail: '',
    recipientAddress: '',
    recipientPostalCode: '',
    recipientCity: '',
    recipientProvince: '',
    billingPayer: 'remitente',
    billingClient: {
      fullName: 'Ana',
      nif: '',
      email: '',
      phone: '',
      address: '',
      city: '',
      postalCode: '',
    },
    status: 'confirmada',
    paymentAttemptStatus: 'confirmed',
    paymentReference: '',
    adminNote: '',
    createdAt: '',
    dailyRouteId: 'route',
    accompanyingDocuments: [],
    notes: '',
    amountCents: 1000,
    desiredDate: '2026-12-10',
    origin: 'Madrid',
    destination: 'Valencia',
    animals: [],
  }
  const props = {
    confirming: false,
    formatCurrency: () => '10 €',
    onDownloadInvoice: vi.fn(),
    onDownloadCarriageLetter: vi.fn(),
    onClose: vi.fn(),
  }

  it('shows the later email notice only after payment has been recorded', () => {
    const confirmed = renderToStaticMarkup(
      createElement(PaymentSuccessPanel, { ...props, request }),
    )
    expect(confirmed).toContain('recibirás un email con la hora exacta')
    const pending = renderToStaticMarkup(
      createElement(PaymentSuccessPanel, {
        ...props,
        request: { ...request, status: 'pago_pendiente' },
      }),
    )
    expect(pending).not.toContain('recibirás un email con la hora exacta')
  })
  it('distinguishes a bank decline from an uncertain return', () => {
    const markup = (paymentAttemptStatus: TransportRequest['paymentAttemptStatus']) =>
      renderToStaticMarkup(
        createElement(PaymentSuccessPanel, {
          ...props,
          request: { ...request, status: 'pago_pendiente', paymentAttemptStatus },
          onCheckStatus: vi.fn(),
        }),
      )

    const declined = markup('failed')
    expect(declined).toContain('El pago no se completó')
    expect(declined).toContain('desde la misma reserva')
    expect(declined).not.toContain('Descargar factura')
    const uncertain = markup('started')
    expect(uncertain).toContain('Comprobar estado')
    expect(uncertain).toContain('Pedir ayuda')
    expect(uncertain).not.toContain('Tu transporte está confirmado')
    expect(uncertain).not.toContain('Añadir a Google Calendar')
    expect(markup('review_required')).toContain('No vuelvas a pagar')
  })
})
