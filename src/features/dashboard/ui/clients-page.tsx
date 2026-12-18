import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardContent,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Pagination,
  PopoverContent,
  PopoverTrigger,
} from '@doscientos/ui'
import { ArrowDownUp, Mail, Pencil, Phone, ReceiptText, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { readEnumParam, readPageParam } from '@/shared/lib/search-params'
import type { Client, ClientInvoice, InvoicePayer, Letter, PaginatedResult } from '@/shared/types'
import { SearchFilter, SelectField } from '@/shared/ui/filter-controls'
import { StatusBadge } from '@/shared/ui/status-badge'
import { useUrlParams } from '@/shared/ui/use-url-params'
import { WhatsAppLink } from '@/shared/ui/whatsapp-link'

import { clientOrderRoles } from '../application/client-order-roles'
import {
  CLIENT_LIST_PAGE_SIZE,
  clientSortOptions,
  loadClientById,
  loadClientPage,
  loadClientServiceCounts,
  loadInvoicePage,
  type ClientSort,
  type SortDirection,
} from '../application/paginated-lists'
import { ClientFields } from './client-fields'

type ClientInput = Omit<Client, 'id' | 'createdAt'>
const emptyClient: ClientInput = {
  fullName: '',
  nif: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  postalCode: '',
}
const currency = (value: number) =>
  new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(value)
const payerLabels: Record<InvoicePayer, string> = {
  remitente: 'Remitente',
  destinatario: 'Destinatario',
  manual: 'Empresa u otro',
}
const sortDirections = ['asc', 'desc'] as const

export function ClientsPage({
  letters,
  createRequestId,
  onSave,
  onDelete,
  onOpenDocument,
  onOpenLetter,
}: {
  letters: Letter[]
  createRequestId: number
  onSave: (client: Client | ClientInput) => Promise<Client>
  onDelete: (client: Client) => Promise<void>
  onOpenDocument: (invoice: ClientInvoice) => void
  onOpenLetter: (letterId: string) => void
}) {
  const [editing, setEditing] = useState<Client | null | undefined>(undefined)
  const [deleting, setDeleting] = useState<Client | null>(null)
  const [deletingClient, setDeletingClient] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const [result, setResult] = useState<PaginatedResult<Client>>({ items: [], total: 0 })
  const [selected, setSelected] = useState<Client | null>(null)
  const [clientInvoices, setClientInvoices] = useState<PaginatedResult<ClientInvoice>>({
    items: [],
    total: 0,
  })
  const [serviceCounts, setServiceCounts] = useState({ sent: 0, received: 0, paid: 0 })
  const [loading, setLoading] = useState(true)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [refreshKey, setRefreshKey] = useState(0)
  const { searchParams, updateParams } = useUrlParams()
  const requestedClientId = searchParams.get('client')
  const query = searchParams.get('q') ?? ''
  const sort = readEnumParam(searchParams.get('orden'), clientSortOptions, 'name')
  const direction = readEnumParam(searchParams.get('direccion'), sortDirections, 'asc')
  const requestedPage = readPageParam(searchParams.get('pagina'))
  const pageCount = Math.max(1, Math.ceil(result.total / CLIENT_LIST_PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount)
  const firstRecord = result.total === 0 ? 0 : (page - 1) * CLIENT_LIST_PAGE_SIZE + 1
  const lastRecord = Math.min(page * CLIENT_LIST_PAGE_SIZE, result.total)
  const orders = useMemo(
    () =>
      selected
        ? letters
            .map((letter) => ({ letter, roles: clientOrderRoles(selected, letter) }))
            .filter((order) => order.roles.length > 0)
        : [],
    [letters, selected],
  )

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError('')
    loadClientPage({ query: query.trim(), sort, direction, page: requestedPage })
      .then((nextResult) => {
        if (active) setResult(nextResult)
      })
      .catch(() => {
        if (active) setLoadError('No se ha podido cargar el directorio de clientes.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [direction, query, refreshKey, requestedPage, sort])

  useEffect(() => {
    if (!loading && !loadError && requestedPage > pageCount)
      updateParams({ pagina: pageCount === 1 ? undefined : pageCount })
  }, [loading, loadError, pageCount, requestedPage, updateParams])

  useEffect(() => {
    let active = true
    const fromPage = result.items.find((client) => client.id === requestedClientId)
    if (fromPage) {
      setSelected(fromPage)
      return () => {
        active = false
      }
    }
    if (!requestedClientId) {
      setSelected(result.items[0] ?? null)
      return () => {
        active = false
      }
    }
    loadClientById(requestedClientId)
      .then((client) => {
        if (active) setSelected(client)
      })
      .catch(() => {
        if (active) setSelected(null)
      })
    return () => {
      active = false
    }
  }, [requestedClientId, result.items])

  useEffect(() => {
    let active = true
    if (!selected) {
      setClientInvoices({ items: [], total: 0 })
      return () => {
        active = false
      }
    }
    setLoadingHistory(true)
    loadClientServiceCounts(selected.id)
      .then((counts) => {
        if (active) setServiceCounts(counts)
      })
      .catch(() => {
        if (active) setServiceCounts({ sent: 0, received: 0, paid: 0 })
      })
    loadInvoicePage({
      query: '',
      clientId: selected.id,
      sort: 'date',
      direction: 'desc',
      page: 1,
    })
      .then((invoices) => {
        if (active) setClientInvoices(invoices)
      })
      .catch(() => {
        if (active) setClientInvoices({ items: [], total: 0 })
      })
      .finally(() => {
        if (active) setLoadingHistory(false)
      })
    return () => {
      active = false
    }
  }, [selected])

  useEffect(() => {
    if (createRequestId) setEditing(null)
  }, [createRequestId])

  async function remove(client: Client) {
    setDeletingClient(true)
    setDeleteError('')
    try {
      await onDelete(client)
      if (selected?.id === client.id) updateParams({ client: undefined, pagina: undefined })
      setDeleting(null)
      setRefreshKey((current) => current + 1)
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : 'No se ha podido eliminar el cliente.',
      )
    } finally {
      setDeletingClient(false)
    }
  }

  async function save(client: Client | ClientInput) {
    const saved = await onSave(client)
    if ('id' in client) {
      setSelected(saved)
      setResult((current) => ({
        ...current,
        items: current.items.map((item) => (item.id === saved.id ? saved : item)),
      }))
      updateParams({ client: saved.id })
    }
    setRefreshKey((current) => current + 1)
  }

  return (
    <>
      <div className="clients-workspace">
        <div className="clients-layout">
          <Card className="clients-list">
            <CardContent>
              <div className="clients-list-heading">
                <h3>Directorio</h3>
                <span>{loading ? 'Cargando…' : `${result.total} clientes`}</span>
              </div>
              <div className="client-list-controls">
                <SearchFilter
                  ariaLabel="Buscar clientes"
                  placeholder="Nombre, NIF, email o ciudad"
                  value={query}
                  onChange={(value) => updateParams({ q: value, pagina: undefined })}
                />
                <PopoverTrigger>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    className="client-list-sort-button"
                    aria-label="Cambiar el orden del directorio"
                  >
                    <ArrowDownUp size={16} />
                  </Button>
                  <PopoverContent placement="bottom end" className="client-list-sort-popover">
                    <div className="grid gap-1.5 text-xs font-bold text-[#454545]">
                      <span aria-hidden="true">Ordenar por</span>
                      <SelectField
                        ariaLabel="Ordenar por"
                        value={sort}
                        onChange={(value) =>
                          updateParams({ orden: value as ClientSort, pagina: undefined })
                        }
                        options={[
                          { id: 'name', label: 'Nombre' },
                          { id: 'city', label: 'Ciudad' },
                          { id: 'created_at', label: 'Alta' },
                        ]}
                      />
                    </div>
                    <div className="grid gap-1.5 text-xs font-bold text-[#454545]">
                      <span aria-hidden="true">Dirección</span>
                      <SelectField
                        ariaLabel="Dirección"
                        value={direction}
                        onChange={(value) =>
                          updateParams({ direccion: value as SortDirection, pagina: undefined })
                        }
                        options={[
                          { id: 'asc', label: 'Ascendente' },
                          { id: 'desc', label: 'Descendente' },
                        ]}
                      />
                    </div>
                  </PopoverContent>
                </PopoverTrigger>
              </div>
              {result.items.length === 0 ? (
                <p className="empty-copy">
                  {loadError ||
                    (query
                      ? 'No hay clientes que coincidan con la búsqueda.'
                      : 'Aún no hay clientes. Crea uno o genera la primera factura.')}
                </p>
              ) : (
                <>
                  <div className="client-rows">
                    {result.items.map((client) => (
                      <div className="flex min-w-0 items-center gap-1" key={client.id}>
                        <button
                          type="button"
                          className={`client-row ${selected?.id === client.id ? 'is-selected' : ''}`}
                          onClick={() => updateParams({ client: client.id }, false)}
                        >
                          <span className="client-initials" aria-hidden="true">
                            {client.fullName
                              .split(' ')
                              .slice(0, 2)
                              .map((part) => part[0])
                              .join('')
                              .toUpperCase()}
                          </span>
                          <span>
                            <strong>{client.fullName}</strong>
                            <small>{client.city || client.email || 'Sin datos de contacto'}</small>
                          </span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          className="min-h-10 px-2"
                          aria-label={`Editar a ${client.fullName}`}
                          onClick={() => setEditing(client)}
                        >
                          Editar
                        </Button>
                      </div>
                    ))}
                  </div>
                  <Pagination
                    page={page}
                    pageCount={pageCount}
                    ariaLabel="Paginación de clientes"
                    onPageChange={(nextPage) =>
                      updateParams({ pagina: nextPage === 1 ? undefined : nextPage })
                    }
                    summary={`Mostrando ${firstRecord}–${lastRecord} de ${result.total}`}
                  />
                </>
              )}
            </CardContent>
          </Card>
          {selected ? (
            <div className="client-detail" aria-busy={loadingHistory}>
              <Card>
                <CardContent>
                  <div className="client-profile-head">
                    <div>
                      <h3>{selected.fullName}</h3>
                      <p>{selected.nif || 'NIF pendiente'}</p>
                    </div>
                    <div className="profile-actions">
                      <Button
                        type="button"
                        variant="outline"
                        className="min-h-10"
                        onClick={() => setEditing(selected)}
                      >
                        <Pencil size={16} /> Editar cliente
                      </Button>
                      <button
                        type="button"
                        title="Eliminar cliente"
                        className="danger-action"
                        onClick={() => setDeleting(selected)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                  <p className="empty-copy">
                    Servicios: {serviceCounts.sent} como remitente · {serviceCounts.received} como
                    destinatario · {serviceCounts.paid} como pagador
                  </p>
                  <div className="client-contact-grid">
                    <span>
                      <Phone size={15} /> {selected.phone || 'Teléfono pendiente'}
                      <WhatsAppLink
                        phone={selected.phone}
                        message={`Hola ${selected.fullName}, te escribimos de Kache Envíos.`}
                        recipient={selected.fullName}
                      />
                    </span>
                    <span>
                      <Mail size={15} /> {selected.email || 'Email pendiente'}
                    </span>
                    <span>
                      {[selected.address, selected.postalCode, selected.city]
                        .filter(Boolean)
                        .join(', ') || 'Dirección pendiente'}
                    </span>
                  </div>
                </CardContent>
              </Card>
              <div className="client-history-grid">
                <Card className="client-history-card">
                  <CardContent>
                    <div className="history-heading">
                      <div>
                        <ReceiptText size={18} />
                        <h3>Facturas</h3>
                      </div>
                      <b>{loadingHistory ? '…' : clientInvoices.total}</b>
                    </div>
                    <div className="client-history-content">
                      {clientInvoices.items.length ? (
                        <div className="history-list">
                          {clientInvoices.items.map((invoice) => (
                            <button
                              key={invoice.id}
                              type="button"
                              className="history-link"
                              onClick={() => onOpenDocument(invoice)}
                            >
                              <span className="invoice-mark">F</span>
                              <span>
                                <strong>
                                  {invoice.issuedInvoice?.number ??
                                    invoice.letterId?.replace('CARTA DE PORTE Nº ', '') ??
                                    'Factura libre'}
                                </strong>
                                <small>
                                  {new Date(invoice.createdAt).toLocaleDateString('es-ES')} ·{' '}
                                  {payerLabels[invoice.payer]}
                                  {invoice.cancelledAt && ' · Anulada internamente'}
                                </small>
                              </span>
                              <b>{currency(invoice.total)}</b>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="empty-copy">
                          {loadingHistory
                            ? 'Cargando facturas…'
                            : 'Las facturas del cliente aparecerán aquí.'}
                        </p>
                      )}
                    </div>
                    {loadingHistory && (
                      <span className="history-loading-overlay">Actualizando…</span>
                    )}
                    {clientInvoices.total > clientInvoices.items.length && (
                      <p className="empty-copy">Se muestran las 12 facturas más recientes.</p>
                    )}
                  </CardContent>
                </Card>
                <Card className="client-history-card">
                  <CardContent>
                    <div className="history-heading">
                      <div>
                        <ReceiptText size={18} />
                        <h3>Órdenes</h3>
                      </div>
                      <b>{orders.length}</b>
                    </div>
                    {orders.length ? (
                      <div className="history-list">
                        {orders.map(({ letter, roles }) => (
                          <button
                            key={letter.id}
                            type="button"
                            className="history-link"
                            onClick={() => onOpenLetter(letter.id)}
                          >
                            <span className="order-mark">O</span>
                            <span>
                              <strong>{letter.id.replace('CARTA DE PORTE Nº ', '')}</strong>
                              <small>
                                {letter.origin} → {letter.destination} · {letter.serviceDate}
                              </small>
                              <span className="order-roles">
                                {roles.map((role) => (
                                  <span key={role} className="order-role-chip">
                                    {role}
                                  </span>
                                ))}
                              </span>
                            </span>
                            <StatusBadge
                              status={letter.paymentStatus === 'paid' ? 'pagada' : 'pendiente_pago'}
                            >
                              {letter.complimentary
                                ? 'Pagada · sin factura'
                                : letter.paymentStatus === 'paid'
                                  ? 'Pagada'
                                  : 'Pendiente de pago'}
                            </StatusBadge>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="empty-copy">No hay órdenes relacionadas todavía.</p>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : (
            <Card>
              <CardContent>
                <p className="empty-copy">Selecciona un cliente para consultar su historial.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
      {editing !== undefined && (
        <ClientDialog
          client={editing ?? undefined}
          onClose={() => setEditing(undefined)}
          onSave={save}
        />
      )}
      <AlertDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null)
            setDeleteError('')
          }
        }}
      >
        <AlertDialogContent className="w-[calc(100%-2.5rem)]! max-w-115!">
          <AlertDialogHeader className="gap-1">
            <AlertDialogTitle>Eliminar cliente</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting
                ? `¿Eliminar a ${deleting.fullName}? Solo se permite si no tiene facturas asociadas.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <p className="form-error" role="alert">
              {deleteError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingClient}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={deletingClient}
              onClick={() => deleting && void remove(deleting)}
            >
              {deletingClient ? 'Eliminando…' : 'Eliminar cliente'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function ClientDialog({
  client,
  onClose,
  onSave,
}: {
  client?: Client
  onClose: () => void
  onSave: (client: Client | ClientInput) => Promise<void>
}) {
  const [form, setForm] = useState<Client | ClientInput>(client ?? emptyClient)
  const submitting = useRef(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const update = (field: keyof ClientInput, value: string) => {
    setError('')
    setForm((current) => ({ ...current, [field]: value }))
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (submitting.current) return
    submitting.current = true
    setSaving(true)
    setError('')
    try {
      await onSave(form)
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se ha podido guardar el cliente.')
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !submitting.current) onClose()
      }}
    >
      <DialogContent className="flex! max-h-[calc(100dvh-2rem)]! w-full! max-w-xl! flex-col overflow-hidden!">
        <form className="flex min-h-0 flex-col gap-3" onSubmit={(event) => void submit(event)}>
          <div className="min-h-0 overflow-y-auto overscroll-contain p-1">
            <DialogHeader className="pr-8">
              <DialogTitle>{client ? 'Editar cliente' : 'Nuevo cliente'}</DialogTitle>
              <DialogDescription>
                {client
                  ? 'Los cambios no modifican las facturas ya emitidas.'
                  : 'Añade los datos de contacto y facturación del nuevo cliente.'}
              </DialogDescription>
            </DialogHeader>
            <fieldset disabled={saving} className="client-form client-editor min-w-0 border-0 p-0">
              <ClientFields value={form} onChange={update} />
            </fieldset>
          </div>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <DialogFooter className="flex-row! flex-wrap justify-end border-t pt-3">
            <Button
              type="button"
              variant="outline"
              className="min-h-10"
              disabled={saving}
              onClick={onClose}
            >
              Cancelar
            </Button>
            <Button type="submit" className="min-h-10" disabled={saving}>
              {saving ? 'Guardando…' : client ? 'Guardar cambios' : 'Guardar cliente'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
