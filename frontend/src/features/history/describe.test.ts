import { describe, expect, it } from 'vitest'
import { describeEntry } from '@/features/history/describe'
import type { HistoryEntry } from '@/features/history/types'

const entry = (fields: string[], action: HistoryEntry['action'] = 'changed'): HistoryEntry => ({
  action,
  at: '2026-11-19T13:30:00Z',
  by: null,
  fields,
})

describe('describeEntry', () => {
  it('says Added for the first line', () => {
    expect(describeEntry(entry([], 'added'))).toBe('Added')
  })

  it.each([
    [['notes'], 'Changed notes'],
    [['job_title', 'status'], 'Changed job title and status'],
    [['stage', 'probability', 'close_date'], 'Changed stage, probability and close date'],
    [['organization_id', 'main_contact_id'], 'Changed organization and main contact'],
    [['some_new_field'], 'Changed some new field'],
  ])('names the fields a save changed: %j', (fields, text) => {
    expect(describeEntry(entry(fields))).toBe(text)
  })
})
