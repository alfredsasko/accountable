import type { Ref } from '@/lib/api'
import type { ActivityType, TimelineEntry } from '@/features/activities/types'
import type { StageKey } from '@/features/deals/stages'

export type PeriodKey = 'qtd' | 'ytd' | 'last_quarter' | 'last_year'
export type FollowUpKey = 'week' | 'month' | 'quarter'

export type Bucket = {
  start: string
  end: string
  label: string
  revenue_running: number | null
  deals_won: number | null
}

export type FollowUpItem = {
  id: number
  type: ActivityType
  description: string
  follow_up_date: string
  days_overdue: number | null
  contact: Ref | null
  deal: Ref | null
}

export type Dashboard = {
  today: string
  period: { key: PeriodKey; start: string; end: string; axis_end: string; bucket: 'week' | 'month' }
  won: { revenue: number; deals_won: number; deals_lost: number; win_rate: number | null }
  buckets: Bucket[]
  open: { value: number; count: number; expected_revenue: number; late: number }
  funnel: { stage: StageKey; probability: number; count: number; value: number; expected_revenue: number }[]
  follow_ups: { key: FollowUpKey; range_end: string; label: string; overdue: FollowUpItem[]; upcoming: FollowUpItem[] }
  recent_activity: TimelineEntry[]
}
