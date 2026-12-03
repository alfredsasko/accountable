import { describe, expect, it } from 'vitest'
import { applyMove, boardIndex, placeOf, shownOnBoard } from '@/features/pipeline/board'
import { STAGES, type StageKey } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import type { Board } from '@/features/pipeline/types'

const TODAY = '2026-11-19'

function deal(id: number, stage: StageKey, value: number, extra: Partial<Deal> = {}): Deal {
  const probability = STAGES.find((s) => s.key === stage)!.probability
  return {
    id,
    name: `Deal ${id}`,
    organization: { id: 1, name: 'Acme' },
    main_contact: null,
    stage,
    value,
    probability,
    close_date: '2026-12-31',
    position: 0,
    expected_revenue: Math.floor((value * probability + 50) / 100),
    days_late: null,
    set_by_hand: false,
    created_at: '2026-11-01T10:00:00Z',
    created_by: null,
    updated_at: '2026-11-01T10:00:00Z',
    updated_by: null,
    ...extra,
  }
}

function makeBoard(): Board {
  const byStage: Record<StageKey, Deal[]> = {
    new: [deal(1, 'new', 10_000), deal(2, 'new', 20_000)],
    qualified: [deal(3, 'qualified', 40_000, { probability: 35, set_by_hand: true, expected_revenue: 14_000 })],
    proposal: [deal(4, 'proposal', 5, { close_date: '2026-11-14', days_late: 5 }), deal(5, 'proposal', 8_000)],
    negotiation: [],
    won: [deal(6, 'won', 30_000, { close_date: '2026-11-02' })],
    lost: [],
  }
  const columns = STAGES.map((s) => {
    const deals = byStage[s.key]
    return {
      stage: s.key,
      deals,
      count: deals.length,
      value: deals.reduce((sum, d) => sum + d.value, 0),
      expected_revenue: Math.floor((deals.reduce((sum, d) => sum + d.value * d.probability, 0) + 50) / 100),
    }
  })
  return {
    quarter_start: '2026-10-01',
    columns,
    summary: { open_value: 78_005, open_count: 5, expected_revenue: 21_003, late: 1 },
  }
}

const ids = (board: Board, stage: StageKey) => board.columns.find((c) => c.stage === stage)!.deals.map((d) => d.id)
const column = (board: Board, stage: StageKey) => board.columns.find((c) => c.stage === stage)!

describe('applyMove', () => {
  it('moves a card within its column, changing only its place', () => {
    const board = makeBoard()
    const after = applyMove(board, 1, 'new', 1, TODAY)
    expect(ids(after, 'new')).toEqual([2, 1])
    expect(column(after, 'new').deals[1].probability).toBe(10)
    expect(after.summary).toEqual(board.summary)
  })

  it('keeps a probability set by hand within its column', () => {
    const after = applyMove(makeBoard(), 3, 'qualified', 0, TODAY)
    expect(column(after, 'qualified').deals[0]).toMatchObject({ probability: 35, set_by_hand: true })
  })

  it("moves a card to another column, with the stage's usual probability", () => {
    const after = applyMove(makeBoard(), 3, 'negotiation', 0, TODAY)
    expect(ids(after, 'qualified')).toEqual([])
    expect(ids(after, 'negotiation')).toEqual([3])
    expect(column(after, 'negotiation').deals[0]).toMatchObject({
      stage: 'negotiation',
      probability: 75,
      set_by_hand: false,
      expected_revenue: 30_000,
    })
  })

  it('puts the card at the index given', () => {
    const after = applyMove(makeBoard(), 5, 'new', 1, TODAY)
    expect(ids(after, 'new')).toEqual([1, 5, 2])
    expect(ids(applyMove(makeBoard(), 5, 'new', 99, TODAY), 'new')).toEqual([1, 2, 5])
  })

  it('works out the column and board totals after a move', () => {
    const after = applyMove(makeBoard(), 2, 'proposal', 0, TODAY)
    expect(column(after, 'new')).toMatchObject({ count: 1, value: 10_000, expected_revenue: 1_000 })
    expect(column(after, 'proposal')).toMatchObject({ count: 3, value: 28_005, expected_revenue: 14_003 })
    // 10,000 x 10% + 40,000 x 35% + (20,000 + 8,000) x 50% + 5 x 50%, rounded once
    expect(after.summary).toEqual({ open_value: 78_005, open_count: 5, expected_revenue: 29_003, late: 1 })
  })

  it('takes a won deal out of the open totals and sets its close date', () => {
    const after = applyMove(makeBoard(), 4, 'won', 0, TODAY)
    expect(column(after, 'won').deals[0]).toMatchObject({ probability: 100, close_date: TODAY, days_late: null })
    expect(column(after, 'won')).toMatchObject({ count: 2, value: 30_005 })
    expect(after.summary).toMatchObject({ open_count: 4, open_value: 78_000, late: 0 })
  })

  it('leaves the board it was given as it was, so a failed save can put it back', () => {
    const board = makeBoard()
    const copy = structuredClone(board)
    const after = applyMove(board, 1, 'lost', 0, TODAY)
    expect(board).toEqual(copy)
    expect(placeOf(after, 1)).toEqual({ stage: 'lost', index: 0 })
    // Putting the old board back puts the card back where it was.
    expect(placeOf(board, 1)).toEqual({ stage: 'new', index: 0 })
  })
})

describe('boardIndex', () => {
  // The column holds 10, 11, 12, 13, 14. A search shows only 11 and 13.
  const all = [10, 11, 12, 13, 14]

  it('counts every card in the column when none are hidden', () => {
    expect(boardIndex(all, [10, 11, 99, 12, 13, 14], 99)).toBe(2)
    expect(boardIndex(all, [99, 10, 11, 12, 13, 14], 99)).toBe(0)
    expect(boardIndex(all, [10, 11, 12, 13, 14, 99], 99)).toBe(5)
  })

  it('turns a drop among the cards on show into an index among all of them', () => {
    // Dropped between 11 and 13: just before 13
    expect(boardIndex(all, [11, 99, 13], 99)).toBe(3)
    // Dropped above 11: just before 11
    expect(boardIndex(all, [99, 11, 13], 99)).toBe(1)
    // Dropped below 13: just after 13
    expect(boardIndex(all, [11, 13, 99], 99)).toBe(4)
  })

  it('goes to the top of a column with nothing on show', () => {
    expect(boardIndex(all, [99], 99)).toBe(0)
    expect(boardIndex([], [99], 99)).toBe(0)
  })
})

describe('shownOnBoard', () => {
  const QUARTER = '2026-10-01'

  it('shows every open deal, whatever its close date', () => {
    expect(shownOnBoard('proposal', '2025-01-15', QUARTER)).toBe(true)
    expect(shownOnBoard('new', null, QUARTER)).toBe(true)
  })

  it('shows Won and Lost deals closed this quarter only', () => {
    expect(shownOnBoard('won', '2026-10-01', QUARTER)).toBe(true)
    expect(shownOnBoard('lost', '2026-12-31', QUARTER)).toBe(true)
    expect(shownOnBoard('won', '2026-09-30', QUARTER)).toBe(false)
    expect(shownOnBoard('lost', '2027-01-01', QUARTER)).toBe(false)
    expect(shownOnBoard('won', null, QUARTER)).toBe(false)
  })
})
