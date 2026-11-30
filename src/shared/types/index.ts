export type AnimalSize = 'pequeno' | 'mediano' | 'grande'
export type TransportBoxPrices = Record<AnimalSize, number>
export const defaultTransportBoxPrices: TransportBoxPrices = {
  pequeno: 80,
  mediano: 100,
  grande: 140,
}
export type TransportBoxCategory = AnimalSize | 'paso_rueda'
export type LetterStatus =
  | 'pendiente'
  | 'revisada'
  | 'programada'
  | 'en_ruta'
  | 'entregada'
  | 'cancelada'
export type AppRole = 'admin' | 'user'
export type AccompanyingDocument =
  | 'cartilla_sanitaria'
  | 'microchip'
  | 'pasaporte'
  | 'tatuaje'
  | 'anillo'
  | 'cites'
  | 'otro'
export type NavSection =
  | 'cartas'
  | 'clientes'
  | 'plantillas'
  | 'rutas'
  | 'furgoneta'
  | 'facturas'
  | 'finanzas'
  | 'solicitudes'
  | 'ajustes'
  | 'proximas-rutas'
  | 'mis-transportes'
  | 'solicitar-transporte'

export type DashboardNavigation = {
  section: NavSection
  routeId?: string
  isCreatingLetter: boolean
  isCreatingRequest: boolean
  hrefForSection: (section: NavSection) => string
  navigateToSection: (section: NavSection) => void
  navigateToLetterCreate: () => void
  navigateToRoute: (routeId: string) => void
  navigateToVan: (routeId: string) => void
  navigateToUpcomingRoute: (routeId: string) => void
  navigateToRequestForm: (routeId?: string, options?: { replace?: boolean }) => void
  replaceWithSection: (section: NavSection) => void
}

export const isClientRole = (role: AppRole) => role === 'user'

export interface UserProfile {
  displayName: string
  phone: string
  role: AppRole
}

export interface UserRoleEntry {
  id: string
  email: string
  displayName: string
  role: 'admin' | 'user'
}

export interface Animal {
  id: string
  species: string
  breed: string
  birthDate: string
  weightKg: number
  lengthCm: number
  heightCm: number
  widthCm: number
  size: AnimalSize
  boxCategory?: TransportBoxCategory
  identification?: string
  box?: number
}

export interface Letter {
  id: string
  sender: string
  senderPhone: string
  senderEmail: string
  senderNif: string
  senderAddress: string
  senderPostalCode: string
  senderCity: string
  senderProvince: string
  recipient: string
  recipientPhone: string
  recipientEmail: string
  recipientNif: string
  recipientAddress: string
  recipientPostalCode: string
  recipientCity: string
  recipientProvince: string
  origin: string
  destination: string
  originPoint: string
  destinationPoint: string
  originLatitude?: number
  originLongitude?: number
  destinationLatitude?: number
  destinationLongitude?: number
  accompanyingDocuments: AccompanyingDocument[]
  /** ATES document number printed on the carriage letter. */
  atesNumber?: string
  billingPayer: InvoicePayer
  billingClient: InvoiceClientInput
  route: string
  routeTemplateColor?: string
  serviceDate: string
  status: LetterStatus
  paymentStatus?: 'paid' | 'pending'
  complimentary?: boolean
  issuedInvoiceDraftId?: string | undefined
  animals: Animal[]
  importedAt: string
  extractionEmail?: string
  signedAt?: string
}

export interface LetterDraft {
  reference: string
  routeId: string
  sender: string
  senderPhone: string
  senderEmail: string
  senderNif: string
  senderAddress: string
  senderPostalCode: string
  senderCity: string
  senderProvince: string
  recipient: string
  recipientPhone: string
  recipientEmail: string
  recipientNif: string
  recipientAddress: string
  recipientPostalCode: string
  recipientCity: string
  recipientProvince: string
  origin: string
  destination: string
  originStopId?: string
  destinationStopId?: string
  originPoint: string
  destinationPoint: string
  accompanyingDocuments: AccompanyingDocument[]
  atesNumber: string
  billingPayer: InvoicePayer
  /** Admin-entered total in euros; undefined keeps the suggested box tariff. */
  billingTotal?: string | undefined
  otherPayer: InvoiceClientInput
  signatureConfirmed: boolean
  /** Manual van box; when empty a free compatible box is assigned automatically. */
  boxNumber?: number | undefined
  animals: Array<Omit<Animal, 'id'> & { requestedBoxCategory?: TransportBoxCategory }>
}

export interface Client {
  id: string
  fullName: string
  nif: string
  email: string
  phone: string
  address: string
  city: string
  postalCode: string
  createdAt: string
}

export interface PaginatedResult<Item> {
  items: Item[]
  total: number
}

export type InvoicePayer = 'remitente' | 'destinatario' | 'manual'
export type InvoiceClientInput = Omit<Client, 'id' | 'createdAt'>

export interface PaymentDelivery {
  phone: string
}

export type ManualPaymentMethod = 'Transferencia' | 'Bizum' | 'Tarjeta'
export type ManualLetterSettlement = ManualPaymentMethod | 'complimentary'

export interface ManualInvoiceInput {
  id: string
  client: InvoiceClientInput
  concept: string
  operationDate: string
  total: number
  paymentMethod: ManualPaymentMethod
}

export interface InvoiceFiscalSnapshot {
  number?: string
  issuer?: { name?: string; taxId?: string; address?: string }
  client?: {
    fullName?: string
    nif?: string
    address?: string
    city?: string
    postalCode?: string
    email?: string
    phone?: string
  }
  concept?: string
  net_amount?: number
  vat_rate?: number
  vat_amount?: number
  total_amount?: number
  payment_method?: string
  payment_date?: string
  operation_date?: string
}

export interface IssuedInvoice {
  id: string
  invoiceDraftId: string
  number: string
  issuedAt: string
  fiscalSnapshot: InvoiceFiscalSnapshot
}

export interface ClientInvoice {
  id: string
  letterId: string | null
  clientId: string
  payer: InvoicePayer
  concept: string
  total: number
  status: 'solicitud_pago' | 'emitida'
  createdAt: string
  clientName: string
  clientNif?: string
  issuedInvoice?: IssuedInvoice
  cancelledAt?: string | null
  cancellationReason?: string | null
}

export interface RouteStop {
  id: string
  locality: string
  place: string
  mapUrl: string
  minutes: number
  dwellMinutes?: number
  /** Minutes from route departure, including preceding internal stops. */
  arrivalOffsetMinutes?: number
  alias?: string
  street?: string
  streetNumber?: string
  floor?: string
  postalCode?: string
  province?: string
  country?: string
  latitude: number
  longitude: number
  /** Whether this stop and its location may be shown to customers. */
  clientVisible?: boolean
}

export interface SavedMeetingPoint {
  id: string
  name: string
  locality: string
  place: string
  street: string
  streetNumber: string
  floor: string
  postalCode: string
  province: string
  country: string
  latitude: number
  longitude: number
  clientVisible: boolean
}

export type DailyStopKind = 'parada' | 'recogida' | 'entrega'
export type RouteDirection = 'normal' | 'inversa'

export interface DailyRouteStop extends RouteStop {
  kind: DailyStopKind
  dwellMinutes: number
  /** Manual order of pickup/delivery actions within this stop. New actions follow saved ones. */
  actionOrder?: string[]
}

export interface RouteTemplate {
  id: string
  name: string
  color: string
  stops: RouteStop[]
}

export interface ServiceAction {
  id: string
  letterId: string
  animalId: string
  type: 'recogida' | 'entrega'
  stop: string
  customer: string
  phone: string
  status: 'pendiente' | 'completada' | 'incidencia'
  box?: number
  stopId?: string
  dwellMinutes?: number
  animalLabel?: string
}

export interface DailyRoute {
  id: string
  templateId: string
  date: string
  /** Departure time from the origin as `HH:MM`; defaults to 08:00. */
  startTime?: string
  status: 'activa' | 'cerrada'
  closedAt?: string
  direction?: RouteDirection
  actions: ServiceAction[]
  stops?: DailyRouteStop[]
}

export type TransportRequestStatus =
  | 'pago_pendiente'
  | 'por_verificar'
  | 'confirmada'
  | 'rechazada'
  | 'en_ruta'
  | 'entregada'
  | 'cancelada'

export type TransportPaymentAttemptStatus =
  | 'not_started'
  | 'started'
  | 'confirmation_pending'
  | 'review_required'
  | 'failed'
  | 'confirmed'

export interface TransportRequestAnimal {
  id?: string
  name: string
  ordinal: number
  species: string
  breed: string
  birthDate: string
  weightKg: number
  lengthCm: number
  heightCm: number
  widthCm: number
  size?: AnimalSize
  minimumBoxCategory?: Exclude<TransportBoxCategory, 'paso_rueda'>
  requestedBoxCategory?: TransportBoxCategory
  assignedBoxCategory?: TransportBoxCategory
  /** Pets of the same request with the same id travel in one box. */
  sharedBoxGroup?: string
}

export interface TransportRequest {
  id: string
  requesterId: string
  contactName: string
  contactPhone: string
  contactEmail: string
  senderNif: string
  senderAddress: string
  senderPostalCode: string
  senderCity: string
  senderProvince: string
  recipientName: string
  recipientNif: string
  recipientPhone: string
  recipientEmail: string
  recipientAddress: string
  recipientPostalCode: string
  recipientCity: string
  recipientProvince: string
  billingPayer: InvoicePayer
  billingClient: InvoiceClientInput
  origin: string
  destination: string
  desiredDate: string
  dailyRouteId: string
  originLatitude?: number
  originLongitude?: number
  destinationLatitude?: number
  destinationLongitude?: number
  accompanyingDocuments: AccompanyingDocument[]
  notes: string
  status: TransportRequestStatus
  paymentAttemptStatus: TransportPaymentAttemptStatus
  amountCents: number
  paymentReference: string
  paidAt?: string
  adminNote: string
  createdAt: string
  animals: TransportRequestAnimal[]
}

export interface UpcomingRoute {
  id: string
  serviceDate: string
  /** Departure time from the route origin as `HH:MM`. */
  startTime?: string
  /** Day the last stop is reached; later than `serviceDate` when the route lasts several days. */
  endDate?: string
  routeDirection: RouteDirection
  templateName: string
  templateColor: string
  localities: string[]
  stops: RouteStop[]
}
