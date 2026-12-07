import { Button } from '@doscientos/ui'
import { CircleAlert, LockKeyhole, RefreshCw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { whatsAppUrl } from '@/shared/application/whatsapp-phone'

import { loadPaymentRedirectForm, PaymentLinkError } from '../application/payment-redirect'

const supportUrl = whatsAppUrl('658604933', 'Hola, necesito ayuda con el pago de una reserva.')

type LaunchState =
  | { kind: 'loading' }
  | { kind: 'ready'; form: Awaited<ReturnType<typeof loadPaymentRedirectForm>> }
  | { kind: 'error'; message: string; canRetry: boolean }

export function PaymentLaunchPage() {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState<LaunchState>({ kind: 'loading' })
  const submitting = useRef(false)
  const [openingBank, setOpeningBank] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    function onReturn(event: PageTransitionEvent) {
      if (!event.persisted) return
      submitting.current = false
      setOpeningBank(false)
      setState({ kind: 'loading' })
      setAttempt((value) => value + 1)
    }
    window.addEventListener('pageshow', onReturn)
    return () => window.removeEventListener('pageshow', onReturn)
  }, [])

  useEffect(() => {
    let active = true
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token') ?? ''
    const kind = params.get('kind') === 'transport' ? 'transport' : undefined

    void loadPaymentRedirectForm(token, kind)
      .then((form) => {
        if (active) setState({ kind: 'ready', form })
      })
      .catch((reason: unknown) => {
        if (!active) return
        setState({
          kind: 'error',
          message: reason instanceof Error ? reason.message : 'No se ha podido abrir el pago.',
          canRetry: !(reason instanceof PaymentLinkError),
        })
      })
    return () => {
      active = false
    }
  }, [attempt])

  useEffect(() => {
    if (state.kind !== 'loading') heading.current?.focus()
  }, [state.kind])

  return (
    <main className="loading-screen route-error-state">
      <section className="route-error-card w-full" aria-labelledby="payment-title">
        <div
          className={
            state.kind === 'error'
              ? 'route-error-icon'
              : 'route-error-icon border-[#cde1ca]! bg-[#eaf5e9]! text-[#236742]!'
          }
          aria-hidden="true"
        >
          {state.kind === 'error' ? (
            <CircleAlert size={27} />
          ) : state.kind === 'loading' ? (
            <RefreshCw className="is-spinning motion-reduce:animate-none" size={27} />
          ) : (
            <LockKeyhole size={27} />
          )}
        </div>
        <h1 id="payment-title" ref={heading} tabIndex={-1}>
          {state.kind === 'loading'
            ? 'Preparando el pago'
            : state.kind === 'ready'
              ? 'Paga con CaixaBank'
              : 'No se ha podido abrir el pago'}
        </h1>
        {state.kind === 'loading' && (
          <output className="route-error-copy block">
            Comprobando el enlace. Aún no se ha iniciado el pago.
          </output>
        )}
        {state.kind === 'error' && (
          <p className="route-error-copy" role="alert">
            {state.message}
          </p>
        )}
        {state.kind === 'ready' && (
          <>
            <p className="route-error-copy">
              Introducirás la tarjeta en CaixaBank. Al terminar, volverás aquí para consultar el
              estado.
            </p>
            <form
              action={state.form.endpoint}
              method="post"
              onSubmit={(event) => {
                if (submitting.current) {
                  event.preventDefault()
                  return
                }
                submitting.current = true
                setOpeningBank(true)
              }}
            >
              {Object.entries(state.form.fields).map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <div className="route-error-actions">
                <Button type="submit" disabled={openingBank}>
                  {openingBank ? 'Abriendo CaixaBank…' : 'Continuar a CaixaBank'}
                </Button>
              </div>
            </form>
            {openingBank && (
              <output className="route-error-copy block">
                Espera a que se abra la página del banco.
              </output>
            )}
          </>
        )}
        <div className="route-error-actions flex-wrap">
          {state.kind === 'error' && state.canRetry && (
            <Button
              onClick={() => {
                setState({ kind: 'loading' })
                setAttempt((value) => value + 1)
              }}
            >
              <RefreshCw size={16} aria-hidden="true" /> Reintentar
            </Button>
          )}
          <a className="auth-flow-link" href="/mis-transportes">
            Ver mis transportes
          </a>
          {state.kind === 'error' && supportUrl && (
            <a className="auth-flow-link" href={supportUrl} target="_blank" rel="noreferrer">
              Ayuda con el pago
            </a>
          )}
        </div>
      </section>
    </main>
  )
}
