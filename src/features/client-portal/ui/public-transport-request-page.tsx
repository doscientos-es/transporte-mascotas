import { Button, Card, CardContent } from '@doscientos/ui'
import { CalendarDays, CheckCircle2, CreditCard, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { ensureAnonymousClientSession, OptionalClientAccountCard } from '@/features/auth'
import {
  defaultTransportBoxCatalog,
  type TransportBoxCatalog,
} from '@/shared/application/transport-boxes'
import { AUTH_PATHS } from '@/shared/constants/auth-paths'
import { loadTransportBoxCatalog } from '@/shared/infrastructure/transport-pricing'
import type { UpcomingRoute } from '@/shared/types'
import { BrandLogo } from '@/shared/ui/brand-logo'

import {
  createTransportRequest,
  loadPublicUpcomingRoutes,
  payTransportRequest,
} from '../application/transport-requests'
import { ClientRequestForm, type RequestFormValues } from './client-request-form'

type CreatedRequest = { id: string; contact: RequestFormValues }

export function PublicTransportRequestPage() {
  const [routes, setRoutes] = useState<UpcomingRoute[]>([])
  const [boxCatalog, setBoxCatalog] = useState<TransportBoxCatalog>(defaultTransportBoxCatalog)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<CreatedRequest | null>(null)
  const [accountResult, setAccountResult] = useState<'created' | 'confirmation_pending' | null>(
    null,
  )
  const [paying, setPaying] = useState(false)
  const paymentLocked = useRef(false)
  const initialRouteId = new URLSearchParams(window.location.search).get('ruta') ?? undefined

  useEffect(() => {
    function handlePageShow(event: PageTransitionEvent) {
      if (event.persisted) {
        paymentLocked.current = false
        setPaying(false)
      }
    }
    window.addEventListener('pageshow', handlePageShow)
    return () => window.removeEventListener('pageshow', handlePageShow)
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [nextRoutes, nextBoxCatalog] = await Promise.all([
        loadPublicUpcomingRoutes(),
        loadTransportBoxCatalog(),
      ])
      setRoutes(nextRoutes)
      setBoxCatalog(nextBoxCatalog)
    } catch {
      setError('No hemos podido cargar las próximas salidas. Vuelve a intentarlo.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function submitRequest(values: RequestFormValues) {
    await ensureAnonymousClientSession({
      displayName: values.contactName,
      phone: values.contactPhone,
    })
    const id = await createTransportRequest(values)
    setCreated({ id, contact: values })
  }

  async function pay() {
    if (!created || paymentLocked.current) return
    paymentLocked.current = true
    setPaying(true)
    setError('')
    try {
      window.location.assign(await payTransportRequest(created.id))
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : 'Tu solicitud está guardada, pero no hemos podido abrir el pago. Reinténtalo.',
      )
      paymentLocked.current = false
      setPaying(false)
    }
  }

  return (
    <main className="mx-auto grid w-full max-w-[960px] gap-5 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <BrandLogo className="h-14.5 w-18 object-contain" />
        <a className="auth-flow-link" href={AUTH_PATHS.clientAccess}>
          ¿Ya tienes cuenta? Accede
        </a>
      </header>

      {error && (
        <div className="inline-feedback is-error" role="alert">
          <p>{error}</p>
          {!created && (
            <Button type="button" variant="outline" onClick={() => void load()} disabled={loading}>
              <RefreshCw className={loading ? 'is-spinning' : ''} size={16} /> Reintentar
            </Button>
          )}
        </div>
      )}

      {!created && loading && !routes.length && (
        <Card className="invoice-empty" aria-busy="true">
          <CardContent>
            <RefreshCw className="is-spinning" size={22} />
            <div>
              <h3>Cargando próximas salidas…</h3>
            </div>
          </CardContent>
        </Card>
      )}

      {!created && !loading && !routes.length && !error && (
        <Card className="invoice-empty">
          <CardContent>
            <CalendarDays size={22} />
            <div>
              <h3>No hay salidas publicadas</h3>
              <p>En cuanto programemos nuevas salidas podrás solicitar tu transporte aquí.</p>
            </div>
          </CardContent>
        </Card>
      )}

      {!created && routes.length > 0 && (
        <ClientRequestForm
          routes={routes}
          contactName=""
          contactPhone=""
          contactEmail=""
          onSubmit={submitRequest}
          onCancel={() => window.location.assign(AUTH_PATHS.clientAccess)}
          boxCatalog={boxCatalog}
          initialRouteId={initialRouteId}
          onRouteChange={(routeId) => {
            const url = new URL(window.location.href)
            if (routeId) url.searchParams.set('ruta', routeId)
            else url.searchParams.delete('ruta')
            window.history.replaceState(null, '', url)
          }}
        />
      )}

      {created && (
        <>
          <Card className="table-card client-request-card">
            <CardContent className="grid gap-3">
              <h1 className="m-0 flex items-center gap-2 text-xl font-semibold">
                <CheckCircle2 size={20} aria-hidden="true" /> Solicitud guardada
              </h1>
              <p>
                Puedes pagar sin crear una cuenta. Si ya confirmaste el pago en CaixaBank, consulta
                tu solicitud antes de volver a pagar.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Button type="button" onClick={() => void pay()} disabled={paying}>
                  <CreditCard size={16} aria-hidden="true" />
                  {paying ? 'Preparando el pago…' : 'Continuar al pago'}
                </Button>
                <a className="auth-flow-link" href="/mis-transportes">
                  Ver mi solicitud
                </a>
              </div>
              {accountResult && (
                <output>
                  {accountResult === 'created'
                    ? 'Cuenta creada. Ya puedes acceder desde otro dispositivo.'
                    : 'Revisa tu correo para confirmar la cuenta. Puedes pagar mientras tanto.'}
                </output>
              )}
            </CardContent>
          </Card>
          {!accountResult && (
            <details className="grid gap-3">
              <summary className="cursor-pointer">Crear una cuenta (opcional)</summary>
              <OptionalClientAccountCard
                displayName={created.contact.contactName}
                email={created.contact.contactEmail}
                phone={created.contact.contactPhone}
                title="Guarda tu solicitud en una cuenta"
                description="Podrás consultar el transporte y tus mascotas desde cualquier dispositivo."
                busy={paying}
                onCreated={setAccountResult}
              />
            </details>
          )}
        </>
      )}
    </main>
  )
}
