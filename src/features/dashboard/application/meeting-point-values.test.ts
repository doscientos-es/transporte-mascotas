import { describe, expect, it } from 'vitest'

import { clientVisibilityForStop, stopFieldsFromMeetingPoint } from './meeting-point-values'

describe('stopFieldsFromMeetingPoint', () => {
  it('copies the saved address, instructions, and exact coordinates into a stop form', () => {
    expect(
      stopFieldsFromMeetingPoint({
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
        clientVisible: false,
      }),
    ).toEqual({
      locality: 'Murcia',
      postalCode: '',
      province: '',
      country: 'España',
      street: '',
      streetNumber: '',
      floor: '',
      latitude: '37.9922',
      longitude: '-1.1307',
      indications: 'Gasolinera · Junto a IKEA',
      clientVisible: false,
    })
  })
})

describe('clientVisibilityForStop', () => {
  it('defaults new and legacy stops to visible but preserves an explicit privacy setting', () => {
    expect(clientVisibilityForStop()).toBe(true)
    expect(clientVisibilityForStop(true)).toBe(true)
    expect(clientVisibilityForStop(false)).toBe(false)
  })
})
