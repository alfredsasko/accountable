/** Pure functions for the board: apply a move, work out the totals, and turn a
 *  drop into the index the server needs. */
import { endOfQuarter, format, parseISO } from 'date-fns'
import type { Deal } from '@/features/deals/types'
import {
  CLOSED_STAGES,
  OPEN_STAGES,
  expectedRevenue,
  totalExpectedRevenue,
  usualProbability,
  type StageKey,
} from '@/features/deals/stages'
import type { Board, BoardColumn } from '@/features/pipeline/types'

function daysBetween(earlier: string, later: string): number {
  return Math.round((Date.parse(later) - Date.parse(earlier)) / 86_400_000)
}

/** Open deals always show on the board. Won and Lost show this quarter's deals
 *  only, as the server decides (shown_on_board in deals/service.py). */
export function shownOnBoard(stage: StageKey, closeDate: string | null, quarterStart: string): boolean {
  if (!CLOSED_STAGES.includes(stage)) return true
  const quarterEnd = format(endOfQuarter(parseISO(quarterStart)), 'yyyy-MM-dd')
  return closeDate !== null && quarterStart <= closeDate && closeDate <= quarterEnd
}

/** A column's count, value and expected revenue. */
export function columnTotals(deals: Deal[]): Pick<BoardColumn, 'count' | 'value' | 'expected_revenue'> {
  return {
    count: deals.length,
    value: deals.reduce((sum, d) => sum + d.value, 0),
    expected_revenue: totalExpectedRevenue(deals),
  }
}

/** The board's summary, which counts open deals only. */
export function summarize(columns: BoardColumn[]): Board['summary'] {
  const open = columns.filter((c) => OPEN_STAGES.includes(c.stage)).flatMap((c) => c.deals)
  return {
    open_value: open.reduce((sum, d) => sum + d.value, 0),
    open_count: open.length,
    expected_revenue: totalExpectedRevenue(open),
    late: open.filter((d) => d.days_late !== null).length,
  }
}

/** A deal as it will be after moving to another stage, as the server will make it. */
export function movedDeal(deal: Deal, stage: StageKey, today: string): Deal {
  if (stage === deal.stage) return deal
  const probability = usualProbability(stage)
  const closed = CLOSED_STAGES.includes(stage)
  const closeDate = closed ? today : deal.close_date
  const late = !closed && closeDate !== null && closeDate < today ? daysBetween(closeDate, today) : null
  return {
    ...deal,
    stage,
    probability,
    set_by_hand: false,
    expected_revenue: expectedRevenue(deal.value, probability),
    close_date: closeDate,
    days_late: late,
  }
}

/** The board after a move, with the column and board totals worked out again.
 *  The index counts the column's cards on the board, without the moving one.
 *  The board passed in is left as it is, so it can be put back if the save fails. */
export function applyMove(board: Board, dealId: number, stage: StageKey, index: number, today: string): Board {
  const from = board.columns.find((c) => c.deals.some((d) => d.id === dealId))
  if (!from) return board
  const deal = from.deals.find((d) => d.id === dealId)!
  const moved = movedDeal(deal, stage, today)
  const columns = board.columns.map((column) => {
    let deals = column.deals.filter((d) => d.id !== dealId)
    if (column.stage === stage) {
      const at = Math.max(0, Math.min(index, deals.length))
      deals = [...deals.slice(0, at), moved, ...deals.slice(at)]
    }
    if (column.stage !== stage && column !== from) return column
    return { ...column, ...columnTotals(deals), deals }
  })
  return { ...board, columns, summary: summarize(columns) }
}

/** Where a card dropped among the cards on show lands among all of the column's
 *  cards, when a search hides some of them.
 *
 *  allIds: the column's cards on the board, without the moving card.
 *  shownAfter: the cards on show after the drop, with the moving card in place.
 *  The card goes just before the next card on show, or just after the one before it. */
export function boardIndex(allIds: number[], shownAfter: number[], movingId: number): number {
  const at = shownAfter.indexOf(movingId)
  const next = shownAfter[at + 1]
  if (next !== undefined && allIds.includes(next)) return allIds.indexOf(next)
  const before = shownAfter[at - 1]
  if (before !== undefined && allIds.includes(before)) return allIds.indexOf(before) + 1
  return 0
}

/** Where a deal sits on the board now: its stage and its index in that column. */
export function placeOf(board: Board, dealId: number): { stage: StageKey; index: number } | null {
  for (const column of board.columns) {
    const index = column.deals.findIndex((d) => d.id === dealId)
    if (index >= 0) return { stage: column.stage, index }
  }
  return null
}
