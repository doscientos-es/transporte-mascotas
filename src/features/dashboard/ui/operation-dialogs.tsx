import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@doscientos/ui'
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  CreditCard,
  FilePenLine,
  FilePlus2,
  Pencil,
  Plus,
  Printer,
  Route,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'

import {
  minimumTransportBoxCategory,
  requestedTransportBoxCategory,
  transportAnimalsTotalCents,
  transportBoxCategoryLabel,
  transportBoxCategoryRank,
  transportBoxOptions,
  transportBoxPriceCents,
  type TransportBoxCatalog,
} from '@/shared/application/transport-boxes'
import { isWhatsAppPhone } from '@/shared/application/whatsapp-phone'
import { DEFAULT_ROUTE_START_TIME } from '@/shared/constants/route-defaults'
import type {
  AccompanyingDocument,
  Client,
  DailyRoute,
  DailyRouteStop,
  InvoiceClientInput,
  InvoicePayer,
  Letter,
  LetterDraft,
  ManualLetterSettlement,
  ManualPaymentMethod,
  RouteDirection,
  RouteStop,
  SavedMeetingPoint,
  RouteTemplate,
  TransportBoxCategory,
} from '@/shared/types'

import { lookupAddressSuggestions, type AddressSuggestion } from '../application/address-lookup'
import { DEFAULT_ATES_NUMBER } from '../application/carriage-letter-defaults'
import { invoiceClientFromSaved } from '../application/client-values'
import type { DrivingProgress } from '../application/driving-times'
import { withLetterClient } from '../application/letter-client'
import {
  labelledRouteStops,
  letterDestinationOptions,
  letterOriginOptions,
  withLetterOrigin,
} from '../application/letter-route-stops'
import { validateManualLetterBreeds } from '../application/manual-letter-animals'
import { manualLetterTotalCents } from '../application/manual-letter-total'
import { stopFieldsFromMeetingPoint } from '../application/meeting-point-values'
import { letterRouteOptions, madridIsoDate } from '../application/route-order'
import { mergedStopInstructions } from '../application/stop-instructions'
import { isBoxAssignedToOtherLetter, letterBoxForRoute } from '../application/van'
import { CalculationProgress } from './calculation-progress'
import { ClientLookup } from './client-lookup'
import {
  PaperBand,
  PaperCell,
  PaperHeader,
  PaperParty,
  PaperSheet,
  paperControl,
} from './letter-paper'

type OperationDialogProps = {
  children: ReactNode
  description: string
  icon: ReactNode
  onClose: () => void
  title: string
  wide?: boolean
}

function OperationDialog({
  children,
  description,
  icon,
  onClose,
  title,
  wide = false,
}: OperationDialogProps) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        className={`dialog-card route-create-dialog w-[calc(100%-2.5rem)]! p-6.5! ${wide ? 'max-w-190!' : 'max-w-115!'}`}
      >
        <DialogHeader className="gap-0">
          <div className="dialog-icon">{icon}</div>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

const emptyInvoiceClient = (): InvoiceClientInput => ({
  fullName: '',
  nif: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  postalCode: '',
})
const euros = (cents: number) =>
  (cents / 100).toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })
const speciesOptions: Array<[string, string]> = [
  ['Canina', 'Perro'],
  ['Felina', 'Gato'],
  ['Ave', 'Ave'],
  ['Roedor', 'Roedor'],
  ['Reptil', 'Reptil'],
  ['Otra', 'Otra'],
]
const emptyAnimal = () => ({
  species: '',
  breed: '',
  birthDate: '',
  weightKg: 0,
  lengthCm: 0,
  heightCm: 0,
  widthCm: 0,
  size: 'pequeno' as const,
})
const emptyLetter: LetterDraft = {
  reference: '',
  routeId: '',
  origin: '',
  destination: '',
  originStopId: '',
  destinationStopId: '',
  originPoint: '',
  destinationPoint: '',
  sender: '',
  senderPhone: '',
  senderEmail: '',
  senderNif: '',
  senderAddress: '',
  senderPostalCode: '',
  senderCity: '',
  senderProvince: '',
  recipient: '',
  recipientPhone: '',
  recipientEmail: '',
  recipientNif: '',
  recipientAddress: '',
  recipientPostalCode: '',
  recipientCity: '',
  recipientProvince: '',
  accompanyingDocuments: [],
  atesNumber: DEFAULT_ATES_NUMBER,
  billingPayer: 'remitente',
  otherPayer: emptyInvoiceClient(),
  signatureConfirmed: true,
  animals: [emptyAnimal()],
}
const todayIso = () => {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  return today.toISOString().slice(0, 10)
}

const letterLabelStyles =
  '[&_label]:grid [&_label]:gap-1.5 [&_label]:text-xs [&_label]:font-semibold [&_label]:text-[#454545] [&_input]:h-10'
const letterFieldGrid = `grid gap-3 sm:grid-cols-2 ${letterLabelStyles}`
const letterSelect =
  'border-border bg-background text-foreground focus-visible:ring-ring/50 h-10 w-full min-w-0 rounded-lg border px-2.5 text-sm font-normal outline-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50'

function LetterFormSection({
  step,
  icon,
  title,
  description,
  action,
  children,
}: {
  step?: number
  icon: ReactNode
  title: string
  description: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="border-border bg-card rounded-xl border p-4 sm:p-5">
      <header className="mb-4 flex items-start gap-3">
        <span className="text-accent grid size-8 shrink-0 place-items-center rounded-full bg-[#fff0f1]">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-foreground m-0 text-sm font-semibold">
            {step && <span className="text-muted-foreground mr-1.5 font-normal">{step}.</span>}
            {title}
          </h3>
          <p className="text-muted-foreground mt-0.5 mb-0 text-xs">{description}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export type LetterFormProps = {
  routes: DailyRoute[]
  templates: RouteTemplate[]
  boxCatalog: TransportBoxCatalog
  onClose: () => void
  onCreate: (draft: LetterDraft, settlement?: ManualLetterSettlement) => Promise<void>
  onAddStop: (routeId: string, stop: StopFormValues) => Promise<DailyRouteStop>
  letter?: Letter
  routeId?: string
  canLookupClients?: boolean
}

export function LetterForm({
  routes,
  templates,
  boxCatalog,
  onClose,
  onCreate,
  onAddStop,
  letter,
  routeId,
  canLookupClients = false,
  fullPage = false,
}: LetterFormProps & { fullPage?: boolean }) {
  const isEditing = Boolean(letter)
  const [draft, setDraft] = useState<LetterDraft>(() =>
    letter
      ? {
          reference: letter.id.replace(/^CARTA DE PORTE Nº\s*/i, ''),
          routeId: routeId ?? '',
          boxNumber: letterBoxForRoute(
            routes.find((route) => route.id === routeId) ?? { actions: [] },
            letter.id,
          ),
          sender: letter.sender,
          senderPhone: letter.senderPhone,
          senderEmail: letter.senderEmail,
          senderNif: letter.senderNif,
          senderAddress: letter.senderAddress,
          senderPostalCode: letter.senderPostalCode,
          senderCity: letter.senderCity,
          senderProvince: letter.senderProvince,
          recipient: letter.recipient,
          recipientPhone: letter.recipientPhone,
          recipientEmail: letter.recipientEmail,
          recipientNif: letter.recipientNif,
          recipientAddress: letter.recipientAddress,
          recipientPostalCode: letter.recipientPostalCode,
          recipientCity: letter.recipientCity,
          recipientProvince: letter.recipientProvince,
          origin: letter.origin,
          destination: letter.destination,
          originStopId:
            routes
              .find((route) => route.id === routeId)
              ?.actions.find(
                (action) => action.letterId === letter.id && action.type === 'recogida',
              )?.stopId ?? '',
          destinationStopId:
            routes
              .find((route) => route.id === routeId)
              ?.actions.find((action) => action.letterId === letter.id && action.type === 'entrega')
              ?.stopId ?? '',
          originPoint: letter.originPoint,
          destinationPoint: letter.destinationPoint,
          accompanyingDocuments: letter.accompanyingDocuments,
          atesNumber: letter.atesNumber ?? DEFAULT_ATES_NUMBER,
          billingPayer: letter.billingPayer,
          otherPayer:
            letter.billingPayer === 'manual' ? letter.billingClient : emptyInvoiceClient(),
          signatureConfirmed: false,
          animals: letter.animals.map(
            ({
              species,
              breed,
              birthDate,
              weightKg,
              lengthCm,
              heightCm,
              widthCm,
              size,
              boxCategory,
            }) => ({
              species,
              breed,
              birthDate,
              weightKg,
              lengthCm,
              heightCm,
              widthCm,
              size,
              requestedBoxCategory: boxCategory,
            }),
          ),
        }
      : emptyLetter,
  )
  const [savingMode, setSavingMode] = useState<'request' | 'paid' | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<ManualPaymentMethod>('Transferencia')
  const [complimentary, setComplimentary] = useState(false)
  const [error, setError] = useState('')
  const [addingStopFor, setAddingStopFor] = useState<'origin' | 'destination' | null>(null)
  const creationMode = useRef<'request' | 'paid'>('request')
  const isSaving = savingMode !== null
  const selectedRoute = routes.find((route) => route.id === draft.routeId)
  const boxAlreadyAssigned = Boolean(
    letter &&
    selectedRoute &&
    isBoxAssignedToOtherLetter(selectedRoute, letter.id, draft.boxNumber),
  )
  const selectedTemplate = templates.find((template) => template.id === selectedRoute?.templateId)
  const stops = useMemo(
    () => selectedRoute?.stops ?? selectedTemplate?.stops ?? [],
    [selectedRoute, selectedTemplate],
  )
  const update = <K extends Exclude<keyof LetterDraft, 'animals'>>(
    field: K,
    value: LetterDraft[K],
  ) => setDraft((current) => ({ ...current, [field]: value }))
  const updateAnimal = <K extends keyof LetterDraft['animals'][number]>(
    index: number,
    field: K,
    value: LetterDraft['animals'][number][K],
  ) =>
    setDraft((current) => ({
      ...current,
      animals: current.animals.map((animal, itemIndex) =>
        itemIndex === index ? { ...animal, [field]: value } : animal,
      ),
    }))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const createAsPaid = !isEditing && !complimentary && creationMode.current === 'paid'
    creationMode.current = 'request'
    if (!isWhatsAppPhone(draft.senderPhone) || !isWhatsAppPhone(draft.recipientPhone)) {
      setError('Indica teléfonos válidos para remitente y destinatario.')
      return
    }
    if (!draft.accompanyingDocuments.length) {
      setError('Selecciona al menos un documento que acompañe al animal.')
      return
    }
    if (draft.animals.some((animal) => !animal.birthDate || animal.birthDate > todayIso())) {
      setError('Indica una fecha de nacimiento válida para cada mascota.')
      return
    }
    if (
      draft.originStopId &&
      draft.destinationStopId &&
      !letterDestinationOptions(stops, draft.originStopId).some(
        (stop) => stop.id === draft.destinationStopId,
      )
    ) {
      setError('El destino debe estar después del origen en la ruta.')
      return
    }
    setError('')
    setSavingMode(createAsPaid ? 'paid' : 'request')
    try {
      if (!isEditing) {
        validateManualLetterBreeds(draft.animals)
        if (!complimentary) manualLetterTotalCents(draft, boxCatalog)
      }
      await onCreate(
        draft,
        !isEditing && complimentary ? 'complimentary' : createAsPaid ? paymentMethod : undefined,
      )
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se ha podido guardar la carta.')
    } finally {
      setSavingMode(null)
    }
  }
  function selectRoute(routeId: string) {
    const route = routes.find((item) => item.id === routeId)
    const template = templates.find((item) => item.id === route?.templateId)
    const routeStops = route?.stops ?? template?.stops ?? []
    setDraft((current) => {
      const originOptions = letterOriginOptions(routeStops)
      const origin =
        originOptions.find((stop) => stop.id === current.originStopId) ??
        originOptions.find(
          (stop) => stop.locality.toLocaleLowerCase() === current.origin.toLocaleLowerCase(),
        )
      const destinationOptions = origin ? letterDestinationOptions(routeStops, origin.id) : []
      const destination =
        destinationOptions.find((stop) => stop.id === current.destinationStopId) ??
        destinationOptions.find(
          (stop) => stop.locality.toLocaleLowerCase() === current.destination.toLocaleLowerCase(),
        )
      return {
        ...current,
        routeId,
        origin: origin?.locality ?? '',
        originStopId: origin?.id ?? '',
        destination: destination?.locality ?? '',
        destinationStopId: destination?.id ?? '',
      }
    })
  }
  async function addStop(values: StopFormValues) {
    if (!selectedRoute || !addingStopFor) throw new Error('Selecciona primero una ruta diaria.')
    const stop = await onAddStop(selectedRoute.id, values)
    setDraft((current) =>
      addingStopFor === 'origin'
        ? withLetterOrigin(current, stop)
        : { ...current, destination: stop.locality, destinationStopId: stop.id },
    )
    setAddingStopFor(null)
  }
  const updateAnimalCount = (count: number) =>
    setDraft((current) => ({
      ...current,
      animals: Array.from(
        { length: Math.max(1, Math.min(12, count || 1)) },
        (_, index) => current.animals[index] ?? emptyAnimal(),
      ),
    }))
  const routeOptions = useMemo(
    () => letterRouteOptions(routes, { keepRouteId: routeId }),
    [routes, routeId],
  )
  const form = (
    <form
      className={
        fullPage
          ? 'space-y-4 pb-2.5'
          : 'max-h-[min(69vh,620px)] space-y-4 overflow-y-auto px-2.5 pb-2.5 sm:max-h-[min(68vh,670px)]'
      }
      onInvalidCapture={() => {
        creationMode.current = 'request'
      }}
      onSubmit={(event) => void submit(event)}
    >
      <PaperSheet>
        <PaperHeader
          reference={draft.reference}
          referenceLocked={isEditing}
          onReferenceChange={(value) => update('reference', value)}
          boxNumber={draft.boxNumber}
          boxAlreadyAssigned={boxAlreadyAssigned}
          onBoxNumberChange={(value) => update('boxNumber', value)}
          atesNumber={draft.atesNumber}
          onAtesNumberChange={(value) => update('atesNumber', value)}
        />
        <TripSection
          draft={draft}
          routes={routeOptions}
          templates={templates}
          selectedRoute={selectedRoute}
          stops={stops}
          update={update}
          onRouteChange={selectRoute}
          onOriginChange={(stop) => setDraft((current) => withLetterOrigin(current, stop))}
          onAddStop={setAddingStopFor}
        />
        <ContactsSection
          draft={draft}
          update={update}
          addressLookupEnabled={isEditing}
          onSelectClient={
            canLookupClients && !isEditing
              ? (person, client) => setDraft((current) => withLetterClient(current, person, client))
              : undefined
          }
        />
        <div className="grid md:grid-cols-[1.4fr_1fr]">
          <AnimalsSection
            animals={draft.animals}
            boxCatalog={boxCatalog}
            requireBreed={!isEditing}
            updateAnimal={updateAnimal}
            onCountChange={updateAnimalCount}
            onAdd={() => updateAnimalCount(draft.animals.length + 1)}
            onRemove={(index) =>
              setDraft((current) => ({
                ...current,
                animals: current.animals.filter((_, itemIndex) => itemIndex !== index),
              }))
            }
          />
          <DocumentsSection
            documents={draft.accompanyingDocuments}
            onChange={(documents) =>
              setDraft((current) => ({ ...current, accompanyingDocuments: documents }))
            }
          />
        </div>
        <div className="grid grid-cols-2 border-t-2 border-black text-center text-[11px]">
          <p className="m-0 border-r border-neutral-600 px-2 py-5">Firma del remitente</p>
          <p className="m-0 px-2 py-5">Firma del destinatario</p>
        </div>
        <p className="m-0 border-t border-neutral-600 px-2 py-1.5 text-center text-[11px]">
          Al guardar, la carta queda firmada.
        </p>
      </PaperSheet>
      {!isEditing && (
        <label className="border-border bg-card flex items-start gap-3 rounded-xl border p-4 text-sm">
          <input
            type="checkbox"
            checked={complimentary}
            disabled={isSaving}
            onChange={(event) => setComplimentary(event.target.checked)}
          />
          <span>
            <strong>Servicio gratuito o propio: pagada sin factura</strong>
            <br />
            No se generará factura, solicitud de pago ni ingresos.
          </span>
        </label>
      )}
      {!complimentary && !letter?.complimentary && (
        <BillingAndSignatureSection
          draft={draft}
          totalCents={transportAnimalsTotalCents(draft.animals, boxCatalog)}
          update={update}
          isEditing={isEditing}
          onSelectClient={
            canLookupClients && !isEditing
              ? (client) => update('otherPayer', invoiceClientFromSaved(client))
              : undefined
          }
          onOtherPayerChange={(field, value) =>
            setDraft((current) => ({
              ...current,
              otherPayer: { ...current.otherPayer, [field]: value },
            }))
          }
        />
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="bg-card border-border sticky bottom-0 z-10 grid gap-3 rounded-xl border p-3 shadow-[0_-6px_18px_rgb(0_0_0/6%)] sm:grid-cols-2 sm:p-4">
        <div className="flex flex-col justify-between gap-2">
          <p className="text-muted-foreground m-0 text-xs">
            {letter?.status === 'cancelada'
              ? 'Al guardar, la carta dejará de estar anulada y se asignará a la ruta elegida.'
              : isEditing
                ? 'Guarda los cambios y vuelve a firmar la carta.'
                : complimentary
                  ? 'Crea la carta sin factura ni cobro.'
                  : 'Crea la carta y deja el cobro pendiente.'}
          </p>
          <Button type="submit" disabled={isSaving} className="h-10 w-full">
            <ShieldCheck />{' '}
            {savingMode === 'request'
              ? 'Guardando carta…'
              : isEditing
                ? letter?.status === 'cancelada'
                  ? 'Reasignar y guardar'
                  : 'Firmar y guardar cambios'
                : complimentary
                  ? 'Crear pagada sin factura'
                  : 'Firmar y crear carta'}
          </Button>
        </div>
        {!isEditing && !complimentary && (
          <div className="flex flex-col gap-2 pt-3 sm:pt-0 sm:pl-4">
            <Label className="text-xs font-semibold text-[#454545]">
              Si ya está pagada, método de cobro
              <select
                className={letterSelect}
                value={paymentMethod}
                disabled={isSaving}
                onChange={(event) => setPaymentMethod(event.target.value as ManualPaymentMethod)}
              >
                <option>Transferencia</option>
                <option>Bizum</option>
                <option>Tarjeta</option>
              </select>
            </Label>
            <Button
              type="submit"
              variant="outline"
              disabled={isSaving}
              className="h-10 w-full"
              onClick={() => {
                creationMode.current = 'paid'
              }}
            >
              <ShieldCheck />{' '}
              {savingMode === 'paid' ? 'Creando y emitiendo…' : 'Crear y marcar como pagada'}
            </Button>
          </div>
        )}
      </div>
    </form>
  )
  return (
    <>
      {fullPage ? (
        form
      ) : (
        <OperationDialog
          title={
            letter?.status === 'cancelada'
              ? 'Reasignar carta de porte'
              : isEditing
                ? 'Editar carta de porte'
                : 'Nueva carta de porte'
          }
          description="Completa los datos, revísalos y firma la carta antes de guardarla."
          icon={isEditing ? <FilePenLine size={24} /> : <FilePlus2 size={24} />}
          onClose={onClose}
          wide
        >
          {form}
        </OperationDialog>
      )}
      {addingStopFor && <StopFormDialog onClose={() => setAddingStopFor(null)} onAdd={addStop} />}
    </>
  )
}

export function LetterFormDialog(props: LetterFormProps) {
  return <LetterForm {...props} />
}

function TripSection({
  draft,
  routes,
  templates,
  selectedRoute,
  stops,
  update,
  onRouteChange,
  onOriginChange,
  onAddStop,
}: {
  draft: LetterDraft
  routes: DailyRoute[]
  templates: RouteTemplate[]
  selectedRoute?: DailyRoute
  stops: RouteStop[]
  update: <K extends Exclude<keyof LetterDraft, 'animals'>>(field: K, value: LetterDraft[K]) => void
  onRouteChange: (routeId: string) => void
  onOriginChange: (stop: RouteStop | undefined) => void
  onAddStop: (field: 'origin' | 'destination') => void
}) {
  const itineraryClosed = Boolean(selectedRoute?.closedAt)
  const today = madridIsoDate()
  const upcomingRoutes = routes.filter((route) => route.date >= today)
  const recentRoutes = routes.filter((route) => route.date < today)
  const stopPlaceholder = selectedRoute ? 'Selecciona una parada…' : 'Elige primero una ruta'
  const originStops = letterOriginOptions(stops)
  const destinationStops = letterDestinationOptions(stops, draft.originStopId ?? '')
  const destinationOutsideOptions = Boolean(
    draft.destinationStopId &&
    !destinationStops.some((stop) => stop.id === draft.destinationStopId),
  )
  const invalidDestination = Boolean(draft.originStopId && destinationOutsideOptions)
  const selectedDestination = labelledRouteStops(stops).find(
    (stop) => stop.id === draft.destinationStopId,
  )
  const selectStop = (field: 'origin' | 'destination', stopId: string) => {
    if (stopId === '__new-stop__') {
      onAddStop(field)
      return
    }
    const stop = stops.find((item) => item.id === stopId)
    if (field === 'origin') {
      onOriginChange(stop)
    } else {
      update('destinationStopId', stopId)
      update('destination', stop?.locality ?? '')
    }
  }
  const routeOption = (route: DailyRoute) => {
    const date = new Date(`${route.date}T12:00:00`).toLocaleDateString('es-ES', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
    const name =
      templates.find((item) => item.id === route.templateId)?.name ?? 'Ruta sin plantilla'
    const direction = route.direction === 'inversa' ? ' · sentido inverso' : ''
    return (
      <option value={route.id} key={route.id}>
        {`${date} · ${name}${direction}`}
      </option>
    )
  }
  return (
    <div className="grid grid-cols-1 border-b-2 border-black sm:grid-cols-2">
      <PaperCell label="Ruta diaria" className="sm:col-span-2">
        <select
          className={paperControl}
          value={draft.routeId}
          onChange={(event) => onRouteChange(event.target.value)}
          required
        >
          <option value="">
            {routes.length ? 'Selecciona una ruta…' : 'No hay rutas disponibles'}
          </option>
          {upcomingRoutes.length > 0 && (
            <optgroup label="Próximas salidas">{upcomingRoutes.map(routeOption)}</optgroup>
          )}
          {recentRoutes.length > 0 && (
            <optgroup label="Últimos días">{recentRoutes.map(routeOption)}</optgroup>
          )}
        </select>
      </PaperCell>
      {itineraryClosed && (
        <p className="m-0 border border-neutral-600 bg-neutral-50 px-2 py-1.5 text-[11px] text-neutral-700 sm:col-span-2">
          Itinerario cerrado
        </p>
      )}
      <PaperCell label="Origen (recogida)">
        <select
          className={paperControl}
          value={draft.originStopId ?? ''}
          onChange={(event) => selectStop('origin', event.target.value)}
          disabled={!selectedRoute}
          required
        >
          <option value="">{stopPlaceholder}</option>
          {originStops.map((stop) => (
            <option value={stop.id} key={stop.id}>
              {stop.label}
            </option>
          ))}
          <option value="__new-stop__">+ Añadir nueva parada…</option>
        </select>
      </PaperCell>
      <PaperCell label="Destino (entrega)">
        <select
          className={paperControl}
          value={draft.destinationStopId ?? ''}
          onChange={(event) => selectStop('destination', event.target.value)}
          disabled={!selectedRoute || !draft.originStopId}
          required
        >
          <option value="">{stopPlaceholder}</option>
          {destinationOutsideOptions && (
            <option value={draft.destinationStopId} disabled>
              {selectedDestination?.label ?? draft.destination}
              {invalidDestination && ' · fuera del tramo'}
            </option>
          )}
          {destinationStops.map((stop) => (
            <option value={stop.id} key={stop.id}>
              {stop.label}
            </option>
          ))}
          <option value="__new-stop__">+ Añadir nueva parada…</option>
        </select>
        {invalidDestination && (
          <span className="text-xs text-red-700">El destino debe estar después del origen.</span>
        )}
      </PaperCell>
    </div>
  )
}

type LetterUpdate = <K extends Exclude<keyof LetterDraft, 'animals'>>(
  field: K,
  value: LetterDraft[K],
) => void

export type StopFormValues = Omit<DailyRouteStop, 'id' | 'kind' | 'mapUrl'>

export function StopFormDialog({
  initialStop,
  meetingPoints = [],
  nextStopLocality,
  insertionIndex,
  stopCount,
  onInsertionIndexChange,
  progress,
  onClose,
  onAdd,
}: {
  initialStop?: RouteStop
  meetingPoints?: SavedMeetingPoint[]
  nextStopLocality?: string
  insertionIndex?: number
  stopCount?: number
  onInsertionIndexChange?: (index: number) => void
  /** What the route calculation behind `onAdd` is doing, shown while saving. */
  progress?: DrivingProgress | null
  onClose: () => void
  onAdd: (stop: StopFormValues) => Promise<void>
}) {
  const [locality, setLocality] = useState(initialStop?.locality ?? '')
  const [postalCode, setPostalCode] = useState(initialStop?.postalCode ?? '')
  const [province, setProvince] = useState(initialStop?.province ?? '')
  const [country, setCountry] = useState(initialStop?.country ?? 'España')
  const [street, setStreet] = useState(initialStop?.street ?? '')
  const [streetNumber, setStreetNumber] = useState(initialStop?.streetNumber ?? '')
  const [addressQuery, setAddressQuery] = useState('')
  const [selectedMeetingPointId, setSelectedMeetingPointId] = useState('')
  const [floor, setFloor] = useState(initialStop?.floor ?? '')
  const [latitude, setLatitude] = useState(initialStop?.latitude?.toString() ?? '')
  const [longitude, setLongitude] = useState(initialStop?.longitude?.toString() ?? '')
  const [clientVisible, setClientVisible] = useState(initialStop?.clientVisible ?? false)
  const [indications, setIndications] = useState(
    mergedStopInstructions(initialStop?.alias, initialStop?.place),
  )
  const [minutesToNext, setMinutesToNext] = useState(String(initialStop?.minutes ?? 0))
  const [dwellMinutes, setDwellMinutes] = useState(String(initialStop?.dwellMinutes ?? 15))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([])
  const [addressLookupState, setAddressLookupState] = useState<
    'idle' | 'searching' | 'empty' | 'failed'
  >('idle')
  const selectedAddressQuery = useRef('')
  const selectedSuggestionAlias = useRef('')
  const lookingUpAddress = addressLookupState === 'searching'
  const hasCoordinates = Boolean(latitude.trim() && longitude.trim())
  useEffect(() => {
    if (initialStop) {
      setAddressSuggestions([])
      setAddressLookupState('idle')
      return
    }
    const query = addressQuery.trim()
    if (query.length < 5 || query === selectedAddressQuery.current) {
      setAddressSuggestions([])
      setAddressLookupState('idle')
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setAddressLookupState('searching')
    setAddressSuggestions([])
    const timer = window.setTimeout(() => {
      lookupAddressSuggestions(query, controller.signal)
        .then((suggestions) => {
          if (cancelled) return
          setAddressSuggestions(suggestions)
          setAddressLookupState(suggestions.length ? 'idle' : 'empty')
        })
        .catch((reason: unknown) => {
          if (cancelled || (reason instanceof DOMException && reason.name === 'AbortError')) return
          setAddressLookupState('failed')
        })
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [addressQuery, initialStop])
  function updateAddressQuery(value: string) {
    selectedAddressQuery.current = ''
    setAddressQuery(value)
  }
  function selectAddress(suggestion: AddressSuggestion) {
    setSelectedMeetingPointId('')
    const selectedAddress = [
      suggestion.street,
      suggestion.streetNumber,
      suggestion.postalCode,
      suggestion.locality,
    ]
      .filter(Boolean)
      .join(', ')
    selectedAddressQuery.current = selectedAddress
    setAddressQuery(selectedAddress)
    const previousSuggestionAlias = selectedSuggestionAlias.current
    const manualIndications = indications
      .split(' · ')
      .filter((part) => part.trim() && part.trim() !== previousSuggestionAlias)
    selectedSuggestionAlias.current = suggestion.alias
    setIndications(mergedStopInstructions(suggestion.alias, ...manualIndications))
    setStreet(suggestion.street)
    setStreetNumber(suggestion.streetNumber)
    setLocality(suggestion.locality)
    setPostalCode(suggestion.postalCode)
    setProvince(suggestion.province)
    setCountry(suggestion.country)
    setLatitude(suggestion.latitude?.toString() ?? '')
    setLongitude(suggestion.longitude?.toString() ?? '')
    setAddressSuggestions([])
    setAddressLookupState('idle')
  }
  function selectMeetingPoint(id: string) {
    setSelectedMeetingPointId(id)
    const point = meetingPoints.find((item) => item.id === id)
    if (!point) return
    const fields = stopFieldsFromMeetingPoint(point)
    setClientVisible(fields.clientVisible)
    selectedAddressQuery.current = ''
    setAddressQuery('')
    setLocality(fields.locality)
    setPostalCode(fields.postalCode)
    setProvince(fields.province)
    setCountry(fields.country)
    setStreet(fields.street)
    setStreetNumber(fields.streetNumber)
    setFloor(fields.floor)
    setLatitude(fields.latitude)
    setLongitude(fields.longitude)
    setIndications(fields.indications)
    setAddressSuggestions([])
    setAddressLookupState('idle')
  }
  async function submit(event: { preventDefault: () => void }) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await onAdd({
        locality: locality.trim(),
        postalCode: postalCode.trim(),
        province: province.trim(),
        country: country.trim() || 'España',
        street: street.trim(),
        streetNumber: streetNumber.trim(),
        floor: floor.trim(),
        alias: '',
        place: indications.trim(),
        dwellMinutes: Math.max(0, Number(dwellMinutes) || 0),
        minutes: Math.max(0, Number(minutesToNext) || 0),
        latitude: Number(latitude),
        longitude: Number(longitude),
        clientVisible,
      })
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : initialStop
            ? 'No se ha podido actualizar la parada.'
            : 'No se ha podido añadir la parada.',
      )
    } finally {
      setSaving(false)
    }
  }
  const editing = Boolean(initialStop)
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent className="dialog-card stop-form-dialog-content !w-[calc(100%-2.5rem)] !max-w-[590px] !p-[26px]">
        <DialogHeader className="gap-0">
          <DialogTitle>{editing ? 'Editar parada' : 'Añadir parada'}</DialogTitle>
        </DialogHeader>
        <form className="stop-form-shell" onSubmit={(event) => void submit(event)}>
          <div className="client-form stop-form-fields">
            {!editing && meetingPoints.length > 0 && (
              <Label className="form-span">
                Usar un punto de encuentro guardado
                <select
                  className="stop-form-meeting-point-select"
                  value={selectedMeetingPointId}
                  onChange={(event) => selectMeetingPoint(event.target.value)}
                >
                  <option value="">Completar manualmente</option>
                  {meetingPoints.map((point) => (
                    <option key={point.id} value={point.id}>
                      {point.name} · {point.locality}
                    </option>
                  ))}
                </select>
              </Label>
            )}
            <Label className="meeting-point-visibility form-span" htmlFor="stop-client-visible">
              <input
                id="stop-client-visible"
                type="checkbox"
                aria-label="Visible para clientes"
                checked={clientVisible}
                onChange={(event) => setClientVisible(event.target.checked)}
                disabled={saving}
              />
              <span>
                <strong>Visible para clientes</strong>
                <small>
                  {clientVisible
                    ? 'Esta parada aparecerá en el portal de clientes.'
                    : 'Esta parada se ocultará a los clientes; el personal asignado seguirá viendo la ruta.'}
                </small>
              </span>
            </Label>
            {!editing && (
              <>
                <div className="form-span relative" aria-busy={lookingUpAddress}>
                  <Label>
                    Buscar dirección para autocompletar
                    <Input
                      value={addressQuery}
                      onChange={(event) => updateAddressQuery(event.target.value)}
                      placeholder="Ej. Calle Mayor 12, 28013 Madrid"
                      autoComplete="street-address"
                    />
                  </Label>
                  <p className="stop-form-hint">
                    Elige una sugerencia para rellenar la dirección y obtener las coordenadas del
                    mapa.
                  </p>
                  {lookingUpAddress && (
                    <output className="text-muted-foreground mt-[7px] block text-xs leading-[1.4]">
                      Buscando la dirección… espera antes de completar los demás campos.
                    </output>
                  )}
                  {addressLookupState === 'empty' && (
                    <output className="text-muted-foreground mt-[7px] block text-xs leading-[1.4]">
                      No hemos encontrado esa dirección. Puedes completar los campos manualmente.
                    </output>
                  )}
                  {addressLookupState === 'failed' && (
                    <output className="text-muted-foreground mt-[7px] block text-xs leading-[1.4]">
                      No se ha podido comprobar la dirección. Puedes completar los campos
                      manualmente.
                    </output>
                  )}
                  {addressSuggestions.length > 0 && (
                    <div className="border-border bg-card [&_button]:border-border [&_button]:bg-card [&_span]:text-muted-foreground absolute top-[calc(100%+4px)] right-0 left-0 z-5 overflow-hidden rounded-lg border shadow-[0_10px_24px_rgb(0_0_0_/_12%)] [&_button]:grid [&_button]:w-full [&_button]:gap-0.5 [&_button]:border-0 [&_button]:border-b [&_button]:px-2.5 [&_button]:py-[9px] [&_button]:text-left [&_button:focus-visible]:bg-[#fff0f1] [&_button:focus-visible]:outline-none [&_button:hover]:bg-[#fff0f1] [&_button:last-child]:border-b-0 [&_span]:text-[11px]">
                      {addressSuggestions.map((suggestion) => (
                        <button
                          type="button"
                          key={`${suggestion.street}-${suggestion.streetNumber}-${suggestion.alias}-${suggestion.postalCode}`}
                          onClick={() => selectAddress(suggestion)}
                        >
                          <strong>
                            {suggestion.street}
                            {suggestion.streetNumber ? `, ${suggestion.streetNumber}` : ''}
                          </strong>
                          <span>
                            {[
                              suggestion.alias,
                              suggestion.locality,
                              suggestion.postalCode,
                              suggestion.province,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
            <Label>
              Calle o vía {hasCoordinates ? '(opcional con coordenadas)' : '(obligatorio)'}
              <Input
                value={street}
                onChange={(event) => setStreet(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. Calle Mayor"
                required={!hasCoordinates}
              />
            </Label>
            <Label>
              Número (opcional)
              <Input
                value={streetNumber}
                onChange={(event) => setStreetNumber(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. 12 o s/n"
              />
            </Label>
            <Label>
              Código postal {hasCoordinates ? '(opcional con coordenadas)' : '(obligatorio)'}
              <Input
                value={postalCode}
                onChange={(event) =>
                  setPostalCode(event.target.value.replace(/\D/g, '').slice(0, 5))
                }
                inputMode="numeric"
                disabled={lookingUpAddress}
                placeholder="Ej. 28013"
                required={!hasCoordinates}
              />
            </Label>
            <Label>
              Localidad (obligatoria)
              <Input
                value={locality}
                onChange={(event) => setLocality(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. Madrid"
                required
              />
            </Label>
            <Label>
              Provincia {hasCoordinates ? '(opcional con coordenadas)' : '(obligatoria)'}
              <Input
                value={province}
                onChange={(event) => setProvince(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. Madrid"
                required={!hasCoordinates}
              />
            </Label>
            <Label>
              País (obligatorio)
              <Input
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. España"
                required
              />
            </Label>
            <p className="stop-form-section form-span">Coordenadas del punto (obligatorias)</p>
            <Label>
              Latitud
              <Input
                type="number"
                step="any"
                value={latitude}
                onChange={(event) => setLatitude(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. 40.4168"
                required
              />
              <span className="stop-form-hint">Se usa para ubicar la parada en el mapa.</span>
            </Label>
            <Label>
              Longitud
              <Input
                type="number"
                step="any"
                value={longitude}
                onChange={(event) => setLongitude(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. -3.7038"
                required
              />
              <span className="stop-form-hint">Junto con la latitud, señala el punto exacto.</span>
            </Label>
            <p className="stop-form-section form-span">Información para el conductor</p>
            <Label>
              Piso, portal o local (opcional)
              <Input
                value={floor}
                onChange={(event) => setFloor(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. portal B, local 2"
              />
            </Label>
            <Label className="form-span">
              Indicaciones (opcional)
              <Input
                value={indications}
                onChange={(event) => setIndications(event.target.value)}
                disabled={lookingUpAddress}
                placeholder="Ej. Clínica Sol; entrada principal junto al aparcamiento lateral"
              />
              <span className="stop-form-hint">
                Añade el nombre del sitio y dónde esperar o qué referencia buscar al llegar.
              </span>
            </Label>
            {nextStopLocality ? (
              <Label className="form-span">
                Tiempo de trayecto hasta {nextStopLocality} (minutos)
                <Input
                  type="number"
                  min="0"
                  step="5"
                  inputMode="numeric"
                  value={minutesToNext}
                  onChange={(event) => setMinutesToNext(event.target.value)}
                  disabled={lookingUpAddress}
                />
                <span className="stop-form-hint">
                  Desde {locality.trim() || 'esta parada'} hasta {nextStopLocality}; no se calcula
                  automáticamente con las coordenadas.
                </span>
              </Label>
            ) : (
              <p className="stop-form-hint form-span">
                Esta es la última parada; no tiene un tiempo de trayecto siguiente.
              </p>
            )}
            <Label>
              Tiempo de espera (minutos, obligatorio)
              <Input
                type="number"
                min="0"
                step="5"
                value={dwellMinutes}
                onChange={(event) => setDwellMinutes(event.target.value)}
                disabled={lookingUpAddress}
                required
              />
              <span className="stop-form-hint">
                Minutos que debe esperar el transportista en este punto.
              </span>
            </Label>
            {typeof insertionIndex === 'number' && onInsertionIndexChange && (
              <Label className="form-span">
                Posición de la parada en la ruta
                <select
                  className="stop-form-position-select"
                  value={insertionIndex}
                  onChange={(event) => onInsertionIndexChange(Number(event.target.value))}
                >
                  {Array.from({ length: (stopCount ?? 0) + 1 }, (_, index) => (
                    <option key={index} value={index}>
                      Posición {index + 1}
                      {index === 0 ? ' · al inicio' : index === stopCount ? ' · al final' : ''}
                    </option>
                  ))}
                </select>
              </Label>
            )}
          </div>
          <div className="stop-form-actions">
            {saving && progress !== undefined && (
              <div className="stop-form-progress">
                <strong>Buscando la mejor posición con Google Maps…</strong>
                <CalculationProgress progress={progress} />
              </div>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <div className="stop-form-action-row">
              <Button variant="outline" type="button" disabled={saving} onClick={onClose}>
                Cancelar
              </Button>
              <Button
                className="stop-form-submit"
                type="submit"
                disabled={saving || lookingUpAddress}
              >
                <Pencil /> {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Añadir parada'}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function NewTemplateDialog({
  onClose,
  onCreate,
  template,
  onUpdate,
}: {
  onClose: () => void
  onCreate: (name: string, color: string) => Promise<void>
  template?: RouteTemplate
  onUpdate?: (templateId: string, name: string, color: string) => Promise<void>
}) {
  const editing = Boolean(template)
  const [name, setName] = useState(template?.name ?? '')
  const [color, setColor] = useState(template?.color ?? '#2a4227')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: { preventDefault: () => void }) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      if (template && onUpdate) await onUpdate(template.id, name, color)
      else await onCreate(name, color)
      onClose()
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : editing
            ? 'No se ha podido actualizar la ruta.'
            : 'No se ha podido crear la ruta.',
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <OperationDialog
      title={editing ? 'Editar plantilla de ruta' : 'Nueva plantilla de ruta'}
      description={
        editing
          ? 'Actualiza el nombre o color sin modificar sus paradas.'
          : 'Crea una ruta vacía y añade sus paradas en el orden en que se recorrerán.'
      }
      icon={<Route size={24} />}
      onClose={onClose}
    >
      <form className="client-form" onSubmit={(event) => void submit(event)}>
        <Label className="form-span">
          Nombre de la ruta
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ej. Levante"
            required
          />
        </Label>
        <Label>
          Color identificativo
          <Input type="color" value={color} onChange={(event) => setColor(event.target.value)} />
        </Label>
        {error && (
          <p className="form-error form-span" role="alert">
            {error}
          </p>
        )}
        <Button className="dialog-submit form-span" type="submit" disabled={saving}>
          <Route />{' '}
          {saving
            ? editing
              ? 'Guardando…'
              : 'Creando…'
            : editing
              ? 'Guardar cambios'
              : 'Crear ruta'}
        </Button>
      </form>
    </OperationDialog>
  )
}

function ContactsSection({
  draft,
  update,
  addressLookupEnabled,
  onSelectClient,
}: {
  draft: LetterDraft
  update: LetterUpdate
  addressLookupEnabled: boolean
  onSelectClient?: ((person: 'sender' | 'recipient', client: Client) => void) | undefined
}) {
  const updatePerson = (
    person: 'sender' | 'recipient',
    field: 'Name' | 'Phone' | 'Nif' | 'Email' | 'Address' | 'PostalCode' | 'City' | 'Province',
    value: string,
  ) =>
    update(
      `${person}${field === 'Name' ? '' : field}` as Exclude<keyof LetterDraft, 'animals'>,
      value,
    )
  return (
    <div className="grid border-b-2 border-black md:grid-cols-2">
      <ContactDetails
        title="Remitente"
        subtitle="Quien entrega la mascota"
        person="sender"
        draft={draft}
        addressLookupEnabled={addressLookupEnabled}
        onChange={updatePerson}
        onSelectClient={onSelectClient ? (client) => onSelectClient('sender', client) : undefined}
      />
      <ContactDetails
        title="Destinatario"
        subtitle="Quien recibe la mascota"
        person="recipient"
        draft={draft}
        addressLookupEnabled={addressLookupEnabled}
        onChange={updatePerson}
        onSelectClient={
          onSelectClient ? (client) => onSelectClient('recipient', client) : undefined
        }
      />
    </div>
  )
}

function ContactDetails({
  title,
  subtitle,
  person,
  draft,
  addressLookupEnabled,
  onChange,
  onSelectClient,
}: {
  title: string
  subtitle: string
  person: 'sender' | 'recipient'
  draft: LetterDraft
  addressLookupEnabled: boolean
  onSelectClient?: ((client: Client) => void) | undefined
  onChange: (
    person: 'sender' | 'recipient',
    field: 'Name' | 'Phone' | 'Nif' | 'Email' | 'Address' | 'PostalCode' | 'City' | 'Province',
    value: string,
  ) => void
}) {
  const value = (
    field: 'Name' | 'Phone' | 'Nif' | 'Email' | 'Address' | 'PostalCode' | 'City' | 'Province',
  ) => draft[`${person}${field === 'Name' ? '' : field}` as keyof LetterDraft] as string
  const address = value('Address')
  const [addressSuggestions, setAddressSuggestions] = useState<AddressSuggestion[]>([])
  const [addressLookupState, setAddressLookupState] = useState<
    'idle' | 'searching' | 'empty' | 'failed'
  >('idle')
  const selectedAddress = useRef(address)
  const lookingUpAddress = addressLookupState === 'searching'

  useEffect(() => {
    const query = address.trim()
    if (!addressLookupEnabled || query.length < 5 || query === selectedAddress.current) {
      setAddressSuggestions([])
      setAddressLookupState('idle')
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setAddressLookupState('searching')
    setAddressSuggestions([])
    const timer = window.setTimeout(() => {
      lookupAddressSuggestions(query, controller.signal)
        .then((suggestions) => {
          if (cancelled) return
          setAddressSuggestions(suggestions)
          setAddressLookupState(suggestions.length ? 'idle' : 'empty')
        })
        .catch((reason: unknown) => {
          if (cancelled || (reason instanceof DOMException && reason.name === 'AbortError')) return
          setAddressLookupState('failed')
        })
    }, 400)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [address, addressLookupEnabled])

  function updateAddress(nextAddress: string) {
    selectedAddress.current = ''
    onChange(person, 'Address', nextAddress)
  }

  function selectAddress(suggestion: AddressSuggestion) {
    const nextAddress = [suggestion.street, suggestion.streetNumber].filter(Boolean).join(' ')
    selectedAddress.current = nextAddress
    onChange(person, 'Address', nextAddress)
    onChange(person, 'PostalCode', suggestion.postalCode)
    onChange(person, 'City', suggestion.locality)
    onChange(person, 'Province', suggestion.province)
    setAddressSuggestions([])
    setAddressLookupState('idle')
  }

  const tone = person
  const status =
    addressLookupState === 'searching'
      ? 'Buscando la dirección…'
      : addressLookupState === 'empty'
        ? 'No hemos encontrado esa dirección. Puedes completar los campos manualmente.'
        : addressLookupState === 'failed'
          ? 'No se ha podido comprobar la dirección. Puedes completar los campos manualmente.'
          : ''
  return (
    <PaperParty role={person} title={title} hint={subtitle}>
      {onSelectClient && (
        <div className="col-span-2 border border-neutral-600 p-2">
          <ClientLookup
            label={`Buscar ${title.toLowerCase()} existente (opcional)`}
            onSelect={onSelectClient}
          />
          <p className="mt-1 mb-0 text-[11px]">
            También puedes introducir los datos manualmente. Completa la provincia.
          </p>
        </div>
      )}
      <PaperCell label="Nombre y apellidos" tone={tone} className="col-span-2">
        <input
          className={paperControl}
          value={value('Name')}
          onChange={(event) => onChange(person, 'Name', event.target.value)}
          placeholder="Ej. María García López"
          autoComplete="name"
          required
        />
      </PaperCell>
      <div className="relative flex min-w-0 flex-col" aria-busy={lookingUpAddress}>
        <PaperCell label="Domicilio" tone={tone} className="flex-1">
          <input
            className={paperControl}
            value={address}
            onChange={(event) => updateAddress(event.target.value)}
            placeholder="Ej. Calle Mayor 12"
            autoComplete={addressLookupEnabled ? 'street-address' : 'off'}
            required
          />
          {status && (
            <output className="text-[11px] leading-tight text-neutral-800">{status}</output>
          )}
        </PaperCell>
        {addressSuggestions.length > 0 && (
          <div className="absolute top-full right-0 left-0 z-10 overflow-hidden border border-black bg-white shadow-[0_10px_24px_rgb(0_0_0_/_16%)] [&_button]:grid [&_button]:w-full [&_button]:gap-0.5 [&_button]:border-0 [&_button]:border-b [&_button]:border-neutral-300 [&_button]:bg-white [&_button]:px-2.5 [&_button]:py-2 [&_button]:text-left [&_button:focus-visible]:bg-[#ffd9cf] [&_button:focus-visible]:outline-none [&_button:hover]:bg-[#ffd9cf] [&_button:last-child]:border-b-0 [&_span]:text-[11px] [&_span]:text-neutral-700">
            {addressSuggestions.map((suggestion) => (
              <button
                type="button"
                key={`${suggestion.street}-${suggestion.streetNumber}-${suggestion.postalCode}`}
                onClick={() => selectAddress(suggestion)}
              >
                <strong className="text-xs">
                  {suggestion.street}
                  {suggestion.streetNumber ? `, ${suggestion.streetNumber}` : ''}
                </strong>
                <span>
                  {[suggestion.locality, suggestion.postalCode, suggestion.province]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
      <PaperCell label="DNI / NIF" tone={tone}>
        <input
          className={paperControl}
          value={value('Nif')}
          onChange={(event) => onChange(person, 'Nif', event.target.value)}
          placeholder="Ej. 12345678Z"
          required
        />
      </PaperCell>
      <PaperCell label="Población" tone={tone}>
        <input
          className={paperControl}
          value={value('City')}
          onChange={(event) => onChange(person, 'City', event.target.value)}
          placeholder="Ej. Madrid"
          autoComplete={addressLookupEnabled ? 'address-level2' : 'off'}
          required
        />
      </PaperCell>
      <PaperCell label="Provincia" tone={tone}>
        <input
          className={paperControl}
          value={value('Province')}
          onChange={(event) => onChange(person, 'Province', event.target.value)}
          placeholder="Ej. Madrid"
          autoComplete={addressLookupEnabled ? 'address-level1' : 'off'}
          required
        />
      </PaperCell>
      <PaperCell label="C.P." tone={tone}>
        <input
          className={paperControl}
          value={value('PostalCode')}
          onChange={(event) => onChange(person, 'PostalCode', event.target.value)}
          placeholder="Ej. 28013"
          autoComplete={addressLookupEnabled ? 'postal-code' : 'off'}
          inputMode="numeric"
          required
        />
      </PaperCell>
      <PaperCell label="Teléfono" tone={tone}>
        <input
          className={paperControl}
          type="tel"
          value={value('Phone')}
          onChange={(event) => onChange(person, 'Phone', event.target.value)}
          placeholder="Ej. 612 345 678"
          autoComplete="tel"
          inputMode="tel"
          required
        />
      </PaperCell>
      <PaperCell label="Email (opcional)" tone={tone} className="col-span-2">
        <input
          className={paperControl}
          type="email"
          value={value('Email')}
          onChange={(event) => onChange(person, 'Email', event.target.value)}
          placeholder="nombre@correo.com"
          autoComplete="email"
        />
      </PaperCell>
    </PaperParty>
  )
}

function AnimalsSection({
  animals,
  boxCatalog,
  requireBreed,
  updateAnimal,
  onCountChange,
  onAdd,
  onRemove,
}: {
  animals: LetterDraft['animals']
  boxCatalog: TransportBoxCatalog
  requireBreed: boolean
  updateAnimal: <K extends keyof LetterDraft['animals'][number]>(
    index: number,
    field: K,
    value: LetterDraft['animals'][number][K],
  ) => void
  onCountChange: (count: number) => void
  onAdd: () => void
  onRemove: (index: number) => void
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <PaperBand className="flex items-center justify-between gap-2">
        <span>ESPECIE</span>
        <label className="flex items-center gap-1.5 text-[11px] font-bold tracking-normal">
          Nº animales
          <input
            className="h-7 w-14 border border-neutral-600 bg-white px-1 text-center text-sm font-normal"
            type="number"
            min="1"
            max="12"
            value={animals.length}
            onChange={(event) => onCountChange(Number(event.target.value))}
          />
        </label>
      </PaperBand>
      {animals.map((animal, index) => {
        const minimumCategory = minimumTransportBoxCategory(animal, boxCatalog)
        const requestedCategory = requestedTransportBoxCategory(animal, minimumCategory, boxCatalog)
        const hasMeasurements =
          animal.weightKg > 0 && animal.lengthCm > 0 && animal.heightCm > 0 && animal.widthCm > 0
        return (
          <article className="min-w-0" key={index} aria-label={`Animal ${index + 1}`}>
            <div className="flex items-center justify-between gap-2 border border-neutral-600 bg-neutral-100 px-2 py-0.5">
              <div className="flex items-center gap-2">
                <strong className="text-xs">Animal {index + 1}</strong>
                {hasMeasurements && (
                  <span className="rounded-full border border-neutral-500 bg-white px-2 py-0.5 text-[11px] font-semibold">
                    {transportBoxCategoryLabel(requestedCategory)}
                  </span>
                )}
              </div>
              {animals.length > 1 && (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  className="h-7 px-2 text-[11px]"
                  onClick={() => onRemove(index)}
                >
                  <Trash2 size={14} /> Quitar<span className="sr-only"> animal {index + 1}</span>
                </Button>
              )}
            </div>
            <div className="grid grid-cols-2">
              <PaperCell label="Especie" className="col-span-2">
                <select
                  className={paperControl}
                  value={animal.species}
                  onChange={(event) => updateAnimal(index, 'species', event.target.value)}
                  required
                >
                  <option value="">Selecciona una especie</option>
                  {animal.species &&
                    !speciesOptions.some(([value]) => value === animal.species) && (
                      <option value={animal.species}>{animal.species}</option>
                    )}
                  {speciesOptions.map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </PaperCell>
              <PaperCell label="Raza" className="col-span-2">
                <input
                  className={paperControl}
                  value={animal.breed}
                  onChange={(event) => updateAnimal(index, 'breed', event.target.value)}
                  placeholder={
                    requireBreed ? 'Ej. Labrador, Mestizo…' : 'Opcional · Ej. Labrador, Mestizo…'
                  }
                  required={requireBreed}
                />
              </PaperCell>
              <PaperCell label="Fecha de nacimiento">
                <input
                  className={paperControl}
                  type="date"
                  max={todayIso()}
                  value={animal.birthDate}
                  onChange={(event) => updateAnimal(index, 'birthDate', event.target.value)}
                  required
                />
              </PaperCell>
              <PaperCell label="Peso (kg)">
                <input
                  className={paperControl}
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={animal.weightKg || ''}
                  onChange={(event) => updateAnimal(index, 'weightKg', Number(event.target.value))}
                  placeholder="Ej. 12,5"
                  inputMode="decimal"
                  required
                />
              </PaperCell>
              <PaperCell label="Largo (cm, opcional)">
                <input
                  className={paperControl}
                  type="number"
                  min="1"
                  step="1"
                  value={animal.lengthCm || ''}
                  onChange={(event) => updateAnimal(index, 'lengthCm', Number(event.target.value))}
                  placeholder="Ej. 70"
                  inputMode="numeric"
                />
              </PaperCell>
              <PaperCell label="Alto (cm, opcional)">
                <input
                  className={paperControl}
                  type="number"
                  min="1"
                  step="1"
                  value={animal.heightCm || ''}
                  onChange={(event) => updateAnimal(index, 'heightCm', Number(event.target.value))}
                  placeholder="Ej. 55"
                  inputMode="numeric"
                />
              </PaperCell>
              <PaperCell label="Ancho (cm, opcional)" className="col-span-2">
                <input
                  className={paperControl}
                  type="number"
                  min="1"
                  step="1"
                  value={animal.widthCm || ''}
                  onChange={(event) => updateAnimal(index, 'widthCm', Number(event.target.value))}
                  placeholder="Ej. 30"
                  inputMode="numeric"
                />
              </PaperCell>
              {hasMeasurements && (
                <PaperCell label="Categoría de box" className="col-span-2">
                  <select
                    className={paperControl}
                    value={requestedCategory}
                    onChange={(event) =>
                      updateAnimal(
                        index,
                        'requestedBoxCategory',
                        event.target.value as TransportBoxCategory,
                      )
                    }
                  >
                    {transportBoxOptions(minimumCategory, animal.weightKg, boxCatalog).map(
                      (category) => (
                        <option value={category} key={category}>
                          {transportBoxCategoryLabel(category)} ·{' '}
                          {euros(
                            transportBoxPriceCents(
                              category,
                              { weightKg: animal.weightKg },
                              boxCatalog,
                            ),
                          )}
                          {transportBoxCategoryRank(category) >
                          transportBoxCategoryRank(minimumCategory)
                            ? ' · extra por comodidad'
                            : ''}
                        </option>
                      ),
                    )}
                  </select>
                  <span className="text-[11px] text-neutral-700">
                    Recomendación automática: {transportBoxCategoryLabel(minimumCategory)} ·{' '}
                    {boxCatalog[minimumCategory].dimensions}
                  </span>
                </PaperCell>
              )}
            </div>
          </article>
        )
      })}
      <div className="border border-neutral-600 p-2">
        <Button
          variant="outline"
          type="button"
          className="h-9 w-full border-dashed"
          onClick={onAdd}
          disabled={animals.length >= 12}
        >
          <Plus size={16} /> Añadir otro animal
        </Button>
      </div>
    </div>
  )
}

const accompanyingDocumentOptions: Array<[AccompanyingDocument, string]> = [
  ['cartilla_sanitaria', 'Cartilla sanitaria'],
  ['microchip', 'Microchip'],
  ['pasaporte', 'Pasaporte'],
  ['tatuaje', 'Tatuaje'],
  ['anillo', 'Anillo'],
  ['cites', 'CITES'],
  ['otro', 'Otro'],
]

function DocumentsSection({
  documents,
  onChange,
}: {
  documents: AccompanyingDocument[]
  onChange: (documents: AccompanyingDocument[]) => void
}) {
  const toggle = (document: AccompanyingDocument) =>
    onChange(
      documents.includes(document)
        ? documents.filter((item) => item !== document)
        : [...documents, document],
    )
  return (
    <fieldset className="m-0 flex min-w-0 flex-col border-0 p-0">
      <legend className="sr-only">Documento que acompaña. Marca al menos uno.</legend>
      <PaperBand>
        <span aria-hidden="true">DOCUMENTO QUE ACOMPAÑA</span>
        <span aria-hidden="true" className="block text-[11px] font-normal tracking-normal">
          Marca al menos uno
        </span>
      </PaperBand>
      <div className="grid flex-1 grid-flow-col grid-rows-4">
        {accompanyingDocumentOptions.map(([value, label]) => (
          <label
            className="flex min-h-10 cursor-pointer items-center justify-between gap-2 border border-neutral-600 px-2 text-xs font-semibold focus-within:ring-2 focus-within:ring-black focus-within:ring-inset has-checked:bg-[#ffd9cf]"
            key={value}
          >
            {label}
            <input
              className="size-5 shrink-0 accent-black"
              type="checkbox"
              checked={documents.includes(value)}
              onChange={() => toggle(value)}
            />
          </label>
        ))}
        <div aria-hidden="true" className="min-h-10 border border-neutral-600" />
      </div>
    </fieldset>
  )
}

function BillingAndSignatureSection({
  draft,
  totalCents,
  update,
  isEditing,
  onOtherPayerChange,
  onSelectClient,
}: {
  draft: LetterDraft
  totalCents: number
  update: LetterUpdate
  isEditing: boolean
  onOtherPayerChange: (field: keyof InvoiceClientInput, value: string) => void
  onSelectClient?: ((client: Client) => void) | undefined
}) {
  const payerLabels: Record<InvoicePayer, [string, string]> = {
    remitente: ['Remitente', draft.sender || 'Datos del remitente'],
    destinatario: ['Destinatario', draft.recipient || 'Datos del destinatario'],
    manual: ['Empresa u otro', 'Indicar datos fiscales'],
  }
  return (
    <LetterFormSection
      icon={<CreditCard size={16} />}
      title="¿Quién paga el servicio?"
      description="El correo es opcional. Puedes descargar la carta y, tras confirmar el cobro, la factura para enviarlas por WhatsApp."
    >
      <div className="[&_button]:border-border [&_button]:bg-card [&_button[aria-pressed=true]]:border-accent grid grid-cols-1 gap-2 sm:grid-cols-3 [&_button]:grid [&_button]:min-h-16 [&_button]:gap-1 [&_button]:rounded-lg [&_button]:border [&_button]:p-3 [&_button]:text-left [&_button]:text-[#4b4b4b] [&_button]:transition-colors [&_button:hover]:bg-[#fafafa] [&_button[aria-pressed=true]]:bg-[#fff0f1] [&_button[aria-pressed=true]]:text-[#9f1720] [&_span]:text-[11px] [&_strong]:truncate [&_strong]:text-xs">
        {(Object.keys(payerLabels) as InvoicePayer[]).map((payer) => (
          <button
            type="button"
            aria-pressed={draft.billingPayer === payer}
            className={draft.billingPayer === payer ? 'is-selected' : ''}
            key={payer}
            onClick={() => update('billingPayer', payer)}
          >
            <span>{payerLabels[payer][0]}</span>
            <strong>{payerLabels[payer][1]}</strong>
          </button>
        ))}
      </div>
      {draft.billingPayer === 'manual' && (
        <div
          className={`mt-3 rounded-lg border border-[#e2e2e2] bg-[#fafafa] p-3 sm:p-4 ${letterFieldGrid}`}
        >
          {onSelectClient && (
            <div className="sm:col-span-2">
              <ClientLookup label="Buscar pagador existente (opcional)" onSelect={onSelectClient} />
              <p className="mt-1 mb-0 text-xs">También puedes introducir los datos manualmente.</p>
            </div>
          )}
          <Label className="sm:col-span-2">
            Nombre o razón social
            <Input
              value={draft.otherPayer.fullName}
              onChange={(event) => onOtherPayerChange('fullName', event.target.value)}
              placeholder="Ej. Clínica Veterinaria Sol, S.L."
              required
            />
          </Label>
          <Label>
            NIF / CIF
            <Input
              value={draft.otherPayer.nif}
              onChange={(event) => onOtherPayerChange('nif', event.target.value)}
              placeholder="Ej. B12345678"
              required
            />
          </Label>
          <Label>
            Email (opcional)
            <Input
              type="email"
              value={draft.otherPayer.email}
              onChange={(event) => onOtherPayerChange('email', event.target.value)}
              placeholder="facturacion@empresa.com"
            />
          </Label>
          <Label>
            Teléfono
            <Input
              type="tel"
              value={draft.otherPayer.phone}
              onChange={(event) => onOtherPayerChange('phone', event.target.value)}
              placeholder="Ej. 912 345 678"
              inputMode="tel"
              required
            />
          </Label>
          <Label>
            Código postal
            <Input
              value={draft.otherPayer.postalCode}
              onChange={(event) => onOtherPayerChange('postalCode', event.target.value)}
              placeholder="Ej. 28013"
              inputMode="numeric"
              required
            />
          </Label>
          <Label>
            Dirección fiscal
            <Input
              value={draft.otherPayer.address}
              onChange={(event) => onOtherPayerChange('address', event.target.value)}
              placeholder="Ej. Calle Mayor 12, 2º B"
              required
            />
          </Label>
          <Label>
            Municipio
            <Input
              value={draft.otherPayer.city}
              onChange={(event) => onOtherPayerChange('city', event.target.value)}
              placeholder="Ej. Madrid"
              required
            />
          </Label>
        </div>
      )}
      {!isEditing && (
        <div className="mt-4 rounded-lg border border-[#e2e2e2] bg-[#fafafa] px-3 py-2.5">
          <Label className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-muted-foreground text-xs font-semibold">
              Importe a cobrar (IVA incluido)
            </span>
            <Input
              className="w-36 text-right"
              name="billingTotal"
              type="number"
              inputMode="decimal"
              min="0.01"
              step="0.01"
              value={draft.billingTotal ?? (totalCents / 100).toFixed(2)}
              onChange={(event) => update('billingTotal', event.target.value)}
              aria-describedby="letter-billing-total-hint"
              required
            />
          </Label>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span id="letter-billing-total-hint" className="text-muted-foreground text-[11px]">
              Tarifa sugerida: {euros(totalCents)}. Puedes cobrar más o menos.
            </span>
            {draft.billingTotal !== undefined && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => update('billingTotal', undefined)}
              >
                Usar tarifa sugerida
              </Button>
            )}
          </div>
        </div>
      )}
    </LetterFormSection>
  )
}

export function NewRouteDirectionDialog({
  templates,
  onClose,
  onCreate,
}: {
  templates: RouteTemplate[]
  onClose: () => void
  onCreate: (
    template: RouteTemplate,
    date: string,
    direction?: RouteDirection,
    selectedStopIds?: string[],
    startTime?: string,
  ) => Promise<void>
}) {
  const [date, setDate] = useState('')
  const [startTime, setStartTime] = useState(DEFAULT_ROUTE_START_TIME)
  const [direction, setDirection] = useState<RouteDirection>('normal')
  const [selectedTemplate, setSelectedTemplate] = useState<RouteTemplate | null>(null)
  const [selectedStopIds, setSelectedStopIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const directionLabel = direction === 'normal' ? 'sentido habitual' : 'sentido inverso'
  const orderedStops = selectedTemplate
    ? direction === 'inversa'
      ? selectedTemplate.stops.toReversed()
      : selectedTemplate.stops
    : []

  function selectTemplate(template: RouteTemplate) {
    setSelectedTemplate(template)
    setSelectedStopIds(template.stops.map((stop) => stop.id))
    setError('')
  }

  function toggleStop(stopId: string) {
    setSelectedStopIds((current) =>
      current.includes(stopId) ? current.filter((id) => id !== stopId) : [...current, stopId],
    )
  }

  async function create() {
    const minimumDate = todayIso()
    if (!date) return setError('Selecciona la fecha de servicio.')
    if (date < minimumDate) return setError('La fecha de servicio no puede ser anterior a hoy.')
    if (!startTime) return setError('Indica la hora de salida del origen.')
    if (!selectedTemplate) return setError('Selecciona una plantilla de ruta.')
    if (!selectedStopIds.length) return setError('Marca al menos una parada para crear la ruta.')
    setSaving(true)
    setError('')
    try {
      await onCreate(selectedTemplate, date, direction, selectedStopIds, startTime)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'No se ha podido crear la ruta.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <OperationDialog
      title="Crear ruta diaria"
      description={
        selectedTemplate
          ? 'Revisa las paradas que realizará esta salida. Puedes desmarcar las que no correspondan.'
          : 'Elige primero la fecha, el sentido y una plantilla de ruta.'
      }
      icon={<Route size={24} />}
      onClose={onClose}
    >
      <Label className="date-field">
        Fecha de servicio
        <Input
          type="date"
          min={todayIso()}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
        />
      </Label>
      <Label className="date-field">
        Hora de salida del origen
        <Input
          type="time"
          value={startTime}
          onChange={(event) => setStartTime(event.target.value)}
          required
        />
        <small>Con esta hora se calculan las llegadas a todas las paradas.</small>
      </Label>
      <div className="direction-field">
        <span>Sentido de la ruta</span>
        <div className="route-direction-options">
          <button
            type="button"
            aria-pressed={direction === 'normal'}
            className={direction === 'normal' ? 'is-selected' : ''}
            onClick={() => setDirection('normal')}
          >
            <ArrowRight />
            <strong>Habitual</strong>
            <small>Como está guardada la ruta</small>
          </button>
          <button
            type="button"
            aria-pressed={direction === 'inversa'}
            className={direction === 'inversa' ? 'is-selected' : ''}
            onClick={() => setDirection('inversa')}
          >
            <ArrowLeft />
            <strong>Inverso</strong>
            <small>Las mismas paradas al revés</small>
          </button>
        </div>
        <p>
          Crearás la ruta en <strong>{directionLabel}</strong>.
        </p>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {selectedTemplate ? (
        <section className="route-stop-selection" aria-labelledby="route-stop-selection-title">
          <div className="route-stop-selection-heading">
            <div>
              <strong id="route-stop-selection-title">Paradas de {selectedTemplate.name}</strong>
              <small>
                {selectedStopIds.length} de {selectedTemplate.stops.length} seleccionadas ·{' '}
                {directionLabel}
              </small>
            </div>
            <button type="button" onClick={() => setSelectedTemplate(null)} disabled={saving}>
              Cambiar ruta
            </button>
          </div>
          <div className="route-stop-selection-actions">
            <button
              type="button"
              onClick={() => setSelectedStopIds(selectedTemplate.stops.map((stop) => stop.id))}
              disabled={saving || selectedStopIds.length === selectedTemplate.stops.length}
            >
              Marcar todas
            </button>
            <button
              type="button"
              onClick={() => setSelectedStopIds([])}
              disabled={saving || !selectedStopIds.length}
            >
              Desmarcar todas
            </button>
          </div>
          <div className="route-stop-selection-list">
            {orderedStops.map((stop, index) => (
              <Checkbox
                key={stop.id}
                isSelected={selectedStopIds.includes(stop.id)}
                onChange={() => toggleStop(stop.id)}
                isDisabled={saving}
              >
                <span>{index + 1}</span>
                <strong>{stop.locality}</strong>
                {stop.place && <small>{stop.place}</small>}
              </Checkbox>
            ))}
          </div>
          <Button className="dialog-submit" disabled={saving} onClick={() => void create()}>
            {saving ? 'Creando…' : 'Crear ruta diaria'}
          </Button>
        </section>
      ) : (
        <div className="dialog-options">
          {templates.map((template) => (
            <button
              type="button"
              key={template.id}
              disabled={saving}
              onClick={() => selectTemplate(template)}
            >
              <span className="template-dot" style={{ background: template.color }} />
              <span>
                <strong>{template.name}</strong>
                <small>
                  {template.stops.length} paradas · {directionLabel}
                </small>
              </span>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
      )}
    </OperationDialog>
  )
}

/* Legacy invoice dialog implementations were removed; delivery is manual-only. */
export function InvoiceDialog({
  letter,
  onClose,
  onGenerate,
}: {
  letter: Letter
  onClose: () => void
  onGenerate: (
    letter: Letter,
    payer: InvoicePayer,
    total: number,
    client: InvoiceClientInput,
  ) => Promise<void>
}) {
  const payerClient = (nextPayer: InvoicePayer): InvoiceClientInput => {
    if (nextPayer === letter.billingPayer) return letter.billingClient
    if (nextPayer === 'manual') return emptyInvoiceClient()
    const sender = nextPayer === 'remitente'
    return {
      fullName: sender ? letter.sender : letter.recipient,
      nif: sender ? letter.senderNif : letter.recipientNif,
      email: sender ? letter.senderEmail : letter.recipientEmail,
      phone: sender ? letter.senderPhone : letter.recipientPhone,
      address: sender ? letter.senderAddress : letter.recipientAddress,
      city: sender ? letter.senderCity : letter.recipientCity,
      postalCode: sender ? letter.senderPostalCode : letter.recipientPostalCode,
    }
  }
  const [payer, setPayer] = useState<InvoicePayer>(letter.billingPayer)
  const [total, setTotal] = useState('200')
  const [generating, setGenerating] = useState(false)
  const [client, setClient] = useState<InvoiceClientInput>(() => payerClient(letter.billingPayer))
  const [error, setError] = useState('')
  const updateClient = (field: keyof InvoiceClientInput, value: string) =>
    setClient((current) => ({ ...current, [field]: value }))
  const selectPayer = (nextPayer: InvoicePayer) => {
    const nextClient = payerClient(nextPayer)
    setPayer(nextPayer)
    setClient(nextClient)
    setError('')
  }
  const generate = async () => {
    setGenerating(true)
    try {
      await onGenerate(letter, payer, Number(total), client)
      onClose()
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'No se ha podido crear la solicitud de pago.',
      )
    } finally {
      setGenerating(false)
    }
  }
  return (
    <OperationDialog
      title="Crear solicitud de pago"
      description="La factura se emitirá y numerará al confirmar el cobro. Completa ahora los datos fiscales que quedarán congelados."
      icon={<Printer size={24} />}
      onClose={onClose}
    >
      <div className="payer-options">
        <button
          type="button"
          aria-pressed={payer === 'remitente'}
          className={payer === 'remitente' ? 'is-selected' : ''}
          onClick={() => selectPayer('remitente')}
        >
          <span>Remitente</span>
          <strong>{letter.sender}</strong>
        </button>
        <button
          type="button"
          aria-pressed={payer === 'destinatario'}
          className={payer === 'destinatario' ? 'is-selected' : ''}
          onClick={() => selectPayer('destinatario')}
        >
          <span>Destinatario</span>
          <strong>{letter.recipient}</strong>
        </button>
        <button
          type="button"
          aria-pressed={payer === 'manual'}
          className={payer === 'manual' ? 'is-selected' : ''}
          onClick={() => selectPayer('manual')}
        >
          <span>Empresa u otro</span>
          <strong>Introducir datos</strong>
        </button>
      </div>
      <div className="client-form invoice-client-form">
        <Label className="form-span">
          Razón social o nombre
          <Input
            value={client.fullName}
            onChange={(event) => updateClient('fullName', event.target.value)}
            autoComplete="name"
            required
          />
        </Label>
        <Label>
          NIF / CIF
          <Input
            value={client.nif}
            onChange={(event) => updateClient('nif', event.target.value)}
            autoComplete="off"
            required
          />
        </Label>
        <Label className="form-span">
          Dirección fiscal
          <Input
            value={client.address}
            onChange={(event) => updateClient('address', event.target.value)}
            autoComplete="street-address"
            required
          />
        </Label>
        <Label>
          Código postal
          <Input
            value={client.postalCode}
            onChange={(event) => updateClient('postalCode', event.target.value)}
            autoComplete="postal-code"
            required
          />
        </Label>
        <Label>
          Ciudad
          <Input
            value={client.city}
            onChange={(event) => updateClient('city', event.target.value)}
            autoComplete="address-level2"
            required
          />
        </Label>
        <Label>
          Email de contacto
          <Input
            type="email"
            value={client.email}
            onChange={(event) => updateClient('email', event.target.value)}
            autoComplete="email"
          />
        </Label>
        <Label>
          Teléfono
          <Input
            type="tel"
            value={client.phone}
            onChange={(event) => updateClient('phone', event.target.value)}
            autoComplete="tel"
          />
        </Label>
      </div>
      <Label className="date-field">
        Total (IVA incluido)
        <Input
          type="number"
          min="0.01"
          step="0.01"
          value={total}
          onChange={(event) => setTotal(event.target.value)}
          required
        />
      </Label>
      <p className="text-muted-foreground text-sm">
        La factura quedará disponible en el CRM para administración. No se enviará por WhatsApp.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <Button className="dialog-submit" disabled={generating} onClick={() => void generate()}>
        <Printer /> {generating ? 'Creando…' : 'Crear solicitud de pago'}
      </Button>
    </OperationDialog>
  )
}

export function NewRouteDialog({
  templates,
  onClose,
  onCreate,
}: {
  templates: RouteTemplate[]
  onClose: () => void
  onCreate: (template: RouteTemplate, date: string) => void
}) {
  const [date, setDate] = useState('')
  return (
    <OperationDialog
      title="Crear ruta diaria"
      description="Se copiarán todas las paradas y se añadirán las recogidas y entregas compatibles con la fecha elegida."
      icon={<Route size={24} />}
      onClose={onClose}
    >
      <Label className="date-field">
        Fecha de servicio
        <Input
          type="date"
          min={todayIso()}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          required
        />
      </Label>
      <div className="dialog-options">
        {templates.map((template) => (
          <button
            type="button"
            key={template.id}
            disabled={!date || date < todayIso()}
            onClick={() => onCreate(template, date)}
          >
            <span className="template-dot" style={{ background: template.color }} />
            <span>
              <strong>{template.name}</strong>
              <small>{template.stops.length} paradas</small>
            </span>
            <ChevronRight size={17} />
          </button>
        ))}
      </div>
    </OperationDialog>
  )
}
