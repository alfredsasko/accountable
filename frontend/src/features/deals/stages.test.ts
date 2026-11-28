import { describe, expect, it } from 'vitest'
import { OPEN_STAGES, STAGES, expectedRevenue, totalExpectedRevenue, usualProbability } from '@/features/deals/stages'

describe('stages', () => {
  it('has the six stages in order with their usual probabilities', () => {
    expect(STAGES.map((s) => [s.name, s.probability])).toEqual([
      ['New', 10],
      ['Qualified', 25],
      ['Proposal', 50],
      ['Negotiation', 75],
      ['Won', 100],
      ['Lost', 0],
    ])
    expect(OPEN_STAGES).toEqual(['new', 'qualified', 'proposal', 'negotiation'])
    expect(usualProbability('proposal')).toBe(50)
  })

  // The same rounding cases as backend/tests/unit/test_stages.py
  it('rounds one deal half up', () => {
    expect(expectedRevenue(10_000, 25)).toBe(2_500)
    expect(expectedRevenue(1, 50)).toBe(1)
    expect(expectedRevenue(3, 50)).toBe(2)
    expect(expectedRevenue(5, 50)).toBe(3)
    expect(expectedRevenue(1, 49)).toBe(0)
    expect(expectedRevenue(12_345, 33)).toBe(4_074)
    expect(expectedRevenue(0, 75)).toBe(0)
  })

  it('rounds a total once at the end', () => {
    const deals = [
      { value: 1, probability: 50 },
      { value: 1, probability: 50 },
      { value: 1, probability: 50 },
    ]
    expect(deals.reduce((sum, d) => sum + expectedRevenue(d.value, d.probability), 0)).toBe(3)
    expect(totalExpectedRevenue(deals)).toBe(2)
    expect(totalExpectedRevenue([])).toBe(0)
    expect(
      totalExpectedRevenue([
        { value: 38_000, probability: 10 },
        { value: 21_000, probability: 90 },
      ]),
    ).toBe(22_700)
  })
})

import { stageChangeMessage } from '@/features/deals/stages'

describe('stageChangeMessage', () => {
  const none = { close_date_set: false, contact_now_customer: null }

  it('words each kind of move', () => {
    expect(stageChangeMessage('Acme renewal', 'negotiation', none, '2026-12-01')).toBe(
      'Acme renewal moved to Negotiation.',
    )
    expect(
      stageChangeMessage(
        'Acme renewal',
        'won',
        { close_date_set: true, contact_now_customer: { name: 'Jane Park' } },
        '2026-11-19',
      ),
    ).toBe('Acme renewal won. Close date set to 2026-11-19. Jane Park is now a customer.')
    expect(
      stageChangeMessage('Acme renewal', 'won', { close_date_set: true, contact_now_customer: null }, '2026-11-19'),
    ).toBe('Acme renewal won. Close date set to 2026-11-19.')
    expect(
      stageChangeMessage('Acme renewal', 'lost', { close_date_set: true, contact_now_customer: null }, '2026-11-19'),
    ).toBe('Acme renewal lost. Close date set to 2026-11-19.')
  })
})
