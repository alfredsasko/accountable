import type { Person } from '@/lib/people'

export type RecordKind = 'organization' | 'contact' | 'deal'

/** One line of a record's history, newest first, ending with its being added. */
export type HistoryEntry = {
  action: 'added' | 'changed'
  at: string
  by: Person | null
  /** The fields the save changed, by their API names, in the form's order */
  fields: string[]
}
