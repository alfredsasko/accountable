import type { Person } from '@/lib/people'
import type { Ref } from '@/lib/api'
import type { Deal } from '@/features/deals/types'
import type { Status } from '@/features/contacts/StatusPill'

export type Contact = {
  id: number
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  organization: Ref | null
  status: Status
  created_at: string
  created_by: Person | null
  updated_at: string
  updated_by: Person | null
}

export type ContactDetail = Contact & { deals: Deal[] }

export type ContactInput = {
  name: string
  email: string | null
  phone: string | null
  job_title: string | null
  organization_id: number | null
  status: Status
}

export type ContactDeletePreview = { deals: number; activities: number }
