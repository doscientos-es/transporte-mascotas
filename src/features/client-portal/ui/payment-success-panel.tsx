import { Button } from '@doscientos/ui'
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  FileDown,
  FileText,
  MapPin,
  PawPrint,
  RefreshCw,
} from 'lucide-react'
import { useState } from 'react'

import { whatsAppUrl } from '@/shared/application/whatsapp-phone'
import type { TransportRequest } from '@/shared/types'

import { formatDate, transportLocationMapsUrl } from '../application/route-maps'
import {
  googleCalendarUrl,
  isConfirmedTransport,
  transportCalendarIcs,
} from '../application/transport-calendar'
import { saveFile } from './save-file'

type Props = {
  request?: TransportRequest
  confirming: boolean
  formatCurrency: (cents: number) => string
  onDownloadInvoice: (requestId: string) => Promise<void>
  onDownloadCarriageLetter: (requestId: string) => Promise<void>
  onClose: () => void
  onCheckStatus?: () => Promise<void>
}

type DocumentKind = 'invoice' | 'letter'

export function PaymentSuccessPanel({
  request,
  confirming,
  formatCurrency,
  onDownloadInvoice,
  onDownloadCarriageLetter,
  onClose,
  onCheckStatus,
}: Props) {
  const [downloading, setDownloading] = useState<DocumentKind | null>(null)
  const [invoiceError, setInvoiceError] = useState('')
  const [checking, setChecking] = useState(false)
  const [checkError, setCheckError] = useState(false)
  const confirmed = request ? isConfirmedTransport(request.status) : false
  const paymentRecorded = Boolean(
    request?.paidAt ||
    request?.status === 'por_verificar' ||
    (request && isConfirmedTransport(request.status)),
  )

  const declined = !paymentRecorded && request?.paymentAttemptStatus === 'failed'
  const inReview = !paymentRecorded && request?.paymentAttemptStatus === 'review_required'
  const supportUrl = whatsAppUrl('658604933', 'Hola, necesito comprobar el estado de un pago.')

  async function checkStatus() {
    if (!onCheckStatus || checking) return
    setChecking(true)
    setCheckError(false)
    try {
      await onCheckStatus()
    } catch {
      setCheckError(true)
    } finally {
      setChecking(false)
    }
  }

  async function downloadDocument(kind: DocumentKind) {
    if (!request || downloading) return
    setDownloading(kind)
    setInvoiceError('')
    try {
      await (kind === 'invoice' ? onDownloadInvoice : onDownloadCarriageLetter)(request.id)
    } catch (reason) {
      setInvoiceError(reason instanceof Error ? reason.message : 'No se ha podido descargar.')
    } finally {
      setDownloading(null)
    }
  }

  function downloadCalendar() {
    if (!request) return
    saveFile(
      new Blob([transportCalendarIcs(request)], { type: 'text/calendar;charset=utf-8' }),
      `transporte-${request.desiredDate}.ics`,
    )
  }

  return (
    <section className="payment-success" aria-live="polite">
      <div className="payment-success-hero">
        {paymentRecorded || confirmed ? (
          <CheckCircle2 size={44} aria-hidden="true" />
        ) : (
          <RefreshCw size={44} aria-hidden="true" />
        )}
        <h2>
          {confirmed
            ? '¡Transporte confirmado!'
            : paymentRecorded
              ? 'Pago recibido; estamos confirmando tu reserva'
              : declined
                ? 'El pago no se completó'
                : inReview
                  ? 'Necesitamos revisar el pago'
                  : confirming
                    ? 'Estamos comprobando el pago con CaixaBank'
                    : 'Aún no hemos podido confirmar el pago'}
        </h2>
        <p>
          {confirmed && request
            ? `Tu transporte está confirmado. Importe: ${formatCurrency(request.amountCents)}.`
            : paymentRecorded && request
              ? `El pago de ${formatCurrency(request.amountCents)} está registrado. No necesitas volver a pagar.`
              : declined
                ? 'CaixaBank confirmó que este intento no se completó. Puedes reintentarlo desde la misma reserva.'
                : inReview
                  ? 'No vuelvas a pagar. Contacta con Kache Envíos para revisar la operación.'
                  : confirming
                    ? 'La confirmación puede tardar unos segundos. No vuelvas a pagar mientras la comprobamos.'
                    : 'No hemos recibido una confirmación final del banco. Comprueba el estado o pide ayuda antes de pagar otra vez.'}
        </p>
      </div>

      {request && (
        <div className="payment-success-summary">
          <div>
            <span>Trayecto</span>
            <strong>
              {request.origin} → {request.destination}
            </strong>
          </div>
          <div>
            <span>Fecha</span>
            <strong>{formatDate(request.desiredDate)}</strong>
          </div>
          <div>
            <span>Mascotas</span>
            <strong>
              <PawPrint size={14} aria-hidden="true" />{' '}
              {request.animals.map((animal) => animal.name?.trim() || animal.species).join(', ')}
            </strong>
          </div>
          <div>
            <span>Estado</span>
            <strong className={confirmed ? 'is-confirmed' : ''}>
              {confirmed ? (
                'Transporte confirmado'
              ) : paymentRecorded ? (
                'Confirmando tu reserva'
              ) : (
                <>
                  <RefreshCw className={confirming ? 'is-spinning' : ''} size={14} />{' '}
                  {declined
                    ? 'Pago no completado'
                    : inReview
                      ? 'En revisión'
                      : confirming
                        ? 'Verificando con CaixaBank…'
                        : 'Pendiente de confirmación'}
                </>
              )}
            </strong>
          </div>
        </div>
      )}

      {request && confirmed && (
        <div className="payment-success-actions">
          <Button
            type="button"
            disabled={!confirmed || Boolean(downloading)}
            onClick={() => void downloadDocument('invoice')}
          >
            {downloading === 'invoice' ? (
              <RefreshCw className="is-spinning" size={16} />
            ) : (
              <FileText size={16} />
            )}
            {downloading === 'invoice' ? 'Descargando…' : 'Descargar factura'}
          </Button>
          <Button
            type="button"
            disabled={!confirmed || Boolean(downloading)}
            onClick={() => void downloadDocument('letter')}
          >
            {downloading === 'letter' ? (
              <RefreshCw className="is-spinning" size={16} />
            ) : (
              <FileDown size={16} />
            )}
            {downloading === 'letter' ? 'Descargando…' : 'Descargar carta de porte'}
          </Button>
          <a
            className="payment-success-link"
            href={googleCalendarUrl(request)}
            target="_blank"
            rel="noreferrer"
          >
            <CalendarPlus size={16} /> Añadir a Google Calendar
          </a>
          <Button type="button" variant="outline" onClick={downloadCalendar}>
            <Download size={16} /> Apple / Outlook (.ics)
          </Button>
          <a
            className="payment-success-link"
            href={transportLocationMapsUrl(
              request.origin,
              request.originLatitude,
              request.originLongitude,
            )}
            target="_blank"
            rel="noreferrer"
          >
            <MapPin size={16} /> Recogida · {request.origin}
          </a>
          <a
            className="payment-success-link"
            href={transportLocationMapsUrl(
              request.destination,
              request.destinationLatitude,
              request.destinationLongitude,
            )}
            target="_blank"
            rel="noreferrer"
          >
            <MapPin size={16} /> Entrega · {request.destination}
          </a>
        </div>
      )}
      {request && paymentRecorded && !confirmed && (
        <p className="payment-success-hint">
          La factura y la carta de porte estarán disponibles en cuanto confirmemos la reserva.
          También podrás descargarlas desde Mis transportes.
        </p>
      )}
      {invoiceError && (
        <p className="payment-success-hint is-error" role="alert">
          {invoiceError}
        </p>
      )}

      <ul className="payment-success-steps">
        {(paymentRecorded || confirmed) && (
          <li>Más adelante recibirás un email con la hora exacta y más detalles del transporte.</li>
        )}
        {confirmed && <li>Ten a mano la documentación y la cartilla de tu mascota.</li>}
        <li>Puedes seguir el estado del transporte en todo momento desde Mis transportes.</li>
      </ul>

      {checkError && (
        <p role="alert">No se ha podido actualizar el estado. Comprueba tu conexión.</p>
      )}
      <div className="flex flex-wrap gap-3">
        {!confirmed && !declined && onCheckStatus && (
          <Button
            type="button"
            variant="outline"
            onClick={() => void checkStatus()}
            disabled={checking || confirming}
          >
            {checking || confirming ? 'Comprobando…' : 'Comprobar estado'}
          </Button>
        )}
        {!confirmed && !declined && !confirming && supportUrl && (
          <a className="payment-success-link" href={supportUrl} target="_blank" rel="noreferrer">
            Pedir ayuda
          </a>
        )}
        <Button type="button" variant="ghost" onClick={onClose}>
          Ver mis transportes
        </Button>
      </div>
    </section>
  )
}
