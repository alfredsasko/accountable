import type { Person } from '@/lib/people'
import type { Ref } from '@/lib/api'
import type { StageKey } from '@/features/deals/stages'

export type Deal = {
  id: number
  name: string
  organization: Ref | null
  main_contact: Ref | null
  stage: StageKey
  value: number
  probability: number
  close_date: string | null
  position: number
  expected_revenue: number
  days_late: number | null
  set_by_hand: boolean
  created_at: string
  created_by: Person | null
  updated_at: string
  updated_by: Person | null
}

export type DealInput = {
  name: string
  organization_id: number
  main_contact_id: number | null
  stage: StageKey
  value: number
  probability: number
  close_date: string | null
}

export type Effects = { close_date_set: boolean; contact_now_customer: Ref | null }
/** A deal after an edit, with what its stage change did */
export type DealSaved = Deal & { effects: Effects }
export type MoveResult = { deal: Deal; effects: Effects }
export type DealDeletePreview = { activities: number; stage_changes: number }
