import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { defaultTransportBoxCatalog } from '@/shared/application/transport-boxes'

import { ClientVisibilityCheckbox } from './client-visibility-checkbox'
import { SettingsPage } from './settings-page'

describe('SettingsPage', () => {
  it('renders the email test action directly in settings', () => {
    const meetingPoint = {
      id: 'meeting-point-1',
      name: 'Gasolinera',
      locality: 'Murcia',
      place: 'Junto a IKEA',
      street: '',
      streetNumber: '',
      floor: '',
      postalCode: '',
      province: '',
      country: 'España',
      latitude: 37.9922,
      longitude: -1.1307,
      clientVisible: true,
    }
    const markup = renderToStaticMarkup(
      createElement(SettingsPage, {
        currentUserId: 'admin-1',
        onNotify: () => {},
        boxCatalog: defaultTransportBoxCatalog,
        onSaveBoxCatalog: async () => {},
        meetingPoints: [meetingPoint],
        onSaveMeetingPoint: async () => {},
        onDeleteMeetingPoint: async () => {},
      }),
    )

    expect(markup).toContain('Usuarios y roles')
    expect(markup).toContain('Prueba de email')
    expect(markup).toContain('Enviar prueba de email')
    expect(markup).toContain('Puntos de encuentro')
    expect(markup).toContain('Añadir punto')
    expect(markup).toContain('Gasolinera · Murcia')
    expect(markup).toContain('Junto a IKEA')
    expect(markup).toContain('Visible a clientes')
    expect(markup).not.toContain('href="/ajustes/email"')
  })
})

describe('customer visibility checkbox', () => {
  it.each([true, false])('renders the stored state: %s', (checked) => {
    const markup = renderToStaticMarkup(
      createElement(ClientVisibilityCheckbox, {
        id: 'visibility',
        checked,
        disabled: false,
        onChange: () => {},
      }),
    )
    expect(markup).toContain('Visible para el cliente')
    expect(markup).toMatch(/<label[^>]*for="visibility"/)
    expect(markup.includes('checked=""')).toBe(checked)
  })
})
