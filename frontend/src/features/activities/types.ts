import type { Ref } from '@/lib/api'
import type { Person } from '@/lib/people'
import type { StageKey } from '@/features/deals/stages'

export type ActivityType = 'note' | 'call' | 'email'

export type TimelineEntry = {
  kind: 'activity' | 'stage_change'
  id: number
  at: string
  type: ActivityType | null
  description: string | null
  follow_up_date: string | null
  follow_up_done: boolean | null
  from_stage: StageKey | null
  to_stage: StageKey | null
  deal: Ref | null
  contact: Ref | null
  /** Who added the activity, or who made the stage change. Stage changes from
   *  before people were recorded have nobody. */
  created_by?: Person | null
  updated_by?: Person | null
}

export type ActivityInput = {
  type: ActivityType
  description: string
  occurred_at: string
  follow_up_date: string | null
  follow_up_done?: boolean
  contact_id?: number | null
  deal_id?: number | null
}
