import type { Deal } from '@/features/deals/types'
import type { StageKey } from '@/features/deals/stages'

export type BoardColumn = {
  stage: StageKey
  count: number
  value: number
  expected_revenue: number
  deals: Deal[]
}

export type BoardSummary = {
  open_value: number
  open_count: number
  expected_revenue: number
  late: number
}

export type Board = {
  quarter_start: string
  columns: BoardColumn[]
  summary: BoardSummary
}
