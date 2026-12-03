import type { Ref } from '@/lib/api'
import type { StageKey } from '@/features/deals/stages'

export type SearchResults = {
  organizations: { id: number; name: string; industry: string | null }[]
  contacts: { id: number; name: string; organization: Ref | null }[]
  deals: { id: number; name: string; organization: Ref | null; stage: StageKey }[]
}
