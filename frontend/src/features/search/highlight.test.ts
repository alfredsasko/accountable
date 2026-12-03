import { describe, expect, it } from 'vitest'
import { highlight } from './highlight'

const matched = (name: string, text: string) =>
  highlight(name, text)
    .filter((part) => part.match)
    .map((part) => part.text)

describe('highlight', () => {
  it('finds the matched part in any case', () => {
    expect(highlight('Acme Freight', 'ACME')).toEqual([
      { text: 'Acme', match: true },
      { text: ' Freight', match: false },
    ])
    expect(matched('Ägir Shipping', 'äGIR')).toEqual(['Ägir'])
  })

  it('finds it in the middle', () => {
    expect(highlight('Big Acme renewal', 'acme')).toEqual([
      { text: 'Big ', match: false },
      { text: 'Acme', match: true },
      { text: ' renewal', match: false },
    ])
  })

  it('treats % and _ as plain characters', () => {
    expect(matched('100% Organic', '0%')).toEqual(['0%'])
    expect(matched('snake_case Ltd', 'e_c')).toEqual(['e_c'])
    expect(matched('snakeXcase Ltd', 'e_c')).toEqual([])
  })

  it('ignores spaces at the ends, and leaves a name with no match whole', () => {
    expect(matched('Acme Freight', '  freight ')).toEqual(['Freight'])
    expect(highlight('Northwind', 'acme')).toEqual([{ text: 'Northwind', match: false }])
    expect(highlight('Northwind', '  ')).toEqual([{ text: 'Northwind', match: false }])
  })
})
