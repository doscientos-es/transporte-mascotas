import { beforeEach, describe, expect, it, vi } from 'vitest'

import { persistClient } from './clients'

const { mocks } = vi.hoisted(() => ({
  mocks: {
    requireSupabase: vi.fn(),
    rpc: vi.fn(),
  },
}))

vi.mock('@/shared/infrastructure/supabase', () => ({
  requireSupabase: mocks.requireSupabase,
  supabase: null,
}))

describe('persistClient', () => {
  const input = {
    fullName: ' Ana Sol ',
    nif: '123',
    email: ' ',
    phone: ' 600000000 ',
    address: 'Calle Sur',
    city: 'Madrid',
    postalCode: '28001',
  }
  const values = {
    full_name: 'Ana Sol',
    nif: '123',
    email: '',
    phone: '600000000',
    address: 'Calle Sur',
    city: 'Madrid',
    postal_code: '28001',
  }
  const existing = { ...input, id: 'a', createdAt: '2026-09-10' }
  const table = {
    update: vi.fn(),
    insert: vi.fn(),
    eq: vi.fn(),
    select: vi.fn(),
    single: vi.fn(),
  }
  const from = vi.fn(() => table)

  beforeEach(() => {
    vi.resetAllMocks()
    table.update.mockReturnThis()
    table.insert.mockReturnThis()
    table.eq.mockReturnThis()
    table.select.mockReturnThis()
    mocks.requireSupabase.mockReturnValue({ from })
    table.single.mockResolvedValue({
      data: { ...values, id: existing.id, created_at: existing.createdAt },
      error: null,
    })
  })

  it('updates only the selected id and returns the saved profile, including cleared fields', async () => {
    const saved = await persistClient(existing)
    expect(from).toHaveBeenCalledWith('clients')
    expect(table.update).toHaveBeenCalledWith(values)
    expect(table.eq).toHaveBeenCalledWith('id', existing.id)
    expect(table.insert).not.toHaveBeenCalled()
    expect(saved).toEqual({ ...existing, fullName: 'Ana Sol', email: '', phone: '600000000' })
  })

  it('only inserts when creating a new profile', async () => {
    await persistClient(input)
    expect(table.insert).toHaveBeenCalledWith(values)
    expect(table.update).not.toHaveBeenCalled()
  })

  it('rejects blank names before sending the update', async () => {
    await expect(persistClient({ ...existing, fullName: '  ' })).rejects.toThrow('Indica el nombre')
    expect(from).not.toHaveBeenCalled()
  })

  it.each([
    ['23505', 'Ya existe un cliente'],
    ['42501', 'permisos de administración'],
    ['PGRST116', 'ya no existe'],
    ['', 'Inténtalo de nuevo'],
  ])('reports failed save %s without inserting a duplicate', async (code, message) => {
    table.single.mockResolvedValue({ data: null, error: { code } })
    await expect(persistClient(existing)).rejects.toThrow(message)
    expect(table.insert).not.toHaveBeenCalled()
  })
})

describe('removePendingPaymentRequest', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    mocks.requireSupabase.mockReturnValue({ rpc: mocks.rpc })
  })

  it('delegates cancellation and its payment guards to the protected database function', async () => {
    const { removePendingPaymentRequest } = await import('./clients')

    await removePendingPaymentRequest('draft-1')

    expect(mocks.rpc).toHaveBeenCalledWith('cancel_invoice_payment_request', {
      p_invoice_id: 'draft-1',
    })
  })

  it('surfaces database guard errors without pretending the request was removed', async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: new Error('No se puede quitar una solicitud con un cobro iniciado o confirmado.'),
    })
    const { removePendingPaymentRequest } = await import('./clients')

    await expect(removePendingPaymentRequest('draft-1')).rejects.toThrow(
      'No se puede quitar una solicitud con un cobro iniciado o confirmado.',
    )
  })
})

describe('invoice history', () => {
  it('maps internal cancellation metadata returned by the paginated list', async () => {
    mocks.requireSupabase.mockReturnValue({ rpc: mocks.rpc })
    mocks.rpc.mockResolvedValue({
      error: null,
      data: {
        total: 1,
        items: [
          {
            id: 'draft',
            letter_id: null,
            client_id: 'client',
            payer: 'manual',
            concept: 'Extra',
            total_amount: '121',
            status: 'emitida',
            created_at: '2026-11-10',
            client_name: 'Test',
            issued_invoice_id: 'issued',
            issued_number: 'F-1',
            issued_at: '2026-11-10',
            fiscal_snapshot: {},
            cancelled_at: '2026-11-18',
            cancellation_reason: 'Duplicada',
          },
        ],
      },
    })
    const { loadInvoicePage } = await import('./clients')
    const page = await loadInvoicePage({ query: '', sort: 'date', direction: 'desc', page: 1 })
    expect(page.items[0]).toMatchObject({
      cancelledAt: '2026-11-18',
      cancellationReason: 'Duplicada',
    })
  })
})
