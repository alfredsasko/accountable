import { describe, expect, it } from 'vitest'
import { initials } from './initials'

describe('initials', () => {
  it.each([
    ['Jane Park', 'JP'],
    ['Jane', 'J'],
    ['jane.park@example.com', 'JP'],
    ['jane@example.com', 'J'],
    ['anne-marie_lee', 'AL'],
    ['  Mary Ann  van Dyke ', 'MD'],
    ['élodie roux', 'ÉR'],
    ['', '?'],
  ])('%s gives %s', (name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})
