import type { Person } from '@/lib/people'
import type { Deal } from '@/features/deals/types'
import type { Status } from '@/features/contacts/StatusPill'

export type Organization = {
  id: number
  name: string
  website: string | null
  industry: string | null
  notes: string | null
  contact_count: number
  open_deal_count: number
  open_value: number
  created_at: string
  created_by: Person | null
  updated_at: string
  updated_by: Person | null
}

export type OrganizationDetail = Organization & {
  won_value: number
  contacts: { id: number; name: string; status: Status; job_title: string | null; email: string | null }[]
  deals: Deal[]
}

export type OrganizationInput = {
  name: string
  website: string | null
  industry: string | null
  notes: string | null
}

export type OrganizationDeletePreview = { contacts: number; deals: number }
