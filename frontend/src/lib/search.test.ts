import { describe, expect, it } from 'vitest'
import { matches } from '@/lib/search'
import { formatDate, money } from '@/lib/format'

describe('search', () => {
  const deal = [
    'Kiln monitoring',
    'Ulverston Steel',
    'Karl Brandt',
    'Proposal',
    money(41_000),
    '50%',
    formatDate('2026-11-14'),
  ]

  it('ignores case', () => {
    expect(matches('KILN', deal)).toBe(true)
    expect(matches('ulverston steel', deal)).toBe(true)
  })

  it('matches any shown column', () => {
    expect(matches('karl', deal)).toBe(true)
    expect(matches('halden', deal)).toBe(false)
  })

  it('finds deals at a stage by its name', () => {
    expect(matches('proposal', deal)).toBe(true)
  })

  it('matches money and dates as shown', () => {
    expect(matches('$41,000', deal)).toBe(true)
    expect(matches('41,0', deal)).toBe(true)
    expect(matches('2026-11-14', deal)).toBe(true)
    expect(matches('41000', deal)).toBe(false)
  })

  it('treats empty text as a match, and skips empty cells', () => {
    expect(matches('  ', deal)).toBe(true)
    expect(matches('x', [null, undefined])).toBe(false)
  })
})
