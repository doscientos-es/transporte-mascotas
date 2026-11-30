import { whatsAppUrl } from '@/shared/application/whatsapp-phone'
import { WhatsAppLink } from '@/shared/ui/whatsapp-link'

import type { RouteClosureResult } from '../application/route-closure'

export function RouteClosureReport({ result }: { result: RouteClosureResult }) {
  return (
    <div className="route-closure-report">
      <p className="route-closure-summary">
        {result.sent === null
          ? 'No se ha podido confirmar el envío de emails. Reintenta los avisos desde la ruta.'
          : `Emails enviados en este intento: ${result.sent}.`}
      </p>
      {result.failedRecipients.length > 0 && (
        <section className="route-closure-section" role="alert">
          <p>No se han enviado estos emails. Reintenta los avisos desde la ruta:</p>
          <ul className="route-closure-contact-list">
            {result.failedRecipients.map((person) => (
              <li className="route-closure-contact-card" key={person.email}>
                <strong>{person.name || 'Sin nombre'}</strong>
                <span>{person.email}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {result.missingEmails.length > 0 && (
        <section className="route-closure-section">
          <p>Sin email válido; contacta por WhatsApp:</p>
          <ul className="route-closure-contact-list">
            {result.missingEmails.map((person, index) => (
              <li
                className="route-closure-contact-card"
                key={`${person.name}-${person.phone}-${index}`}
              >
                <div className="route-closure-contact-details">
                  <strong>{person.name || 'Sin nombre'}</strong>
                  <span>{person.phone || 'Sin teléfono'}</span>
                </div>
                <WhatsAppLink
                  phone={person.phone}
                  recipient={person.name}
                  message="Hola, hemos cerrado las solicitudes para la ruta de tu transporte. Te informaremos de la hora de recogida o entrega."
                />
                {!whatsAppUrl(person.phone) && 'No hay un teléfono válido para WhatsApp.'}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
