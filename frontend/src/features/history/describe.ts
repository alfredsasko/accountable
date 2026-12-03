import type { HistoryEntry } from '@/features/history/types'

/** The fields as the forms name them, in lower case for the middle of a sentence. */
const LABELS: Record<string, string> = {
  name: 'name',
  website: 'website',
  industry: 'industry',
  notes: 'notes',
  email: 'email',
  phone: 'phone',
  job_title: 'job title',
  organization_id: 'organization',
  status: 'status',
  main_contact_id: 'main contact',
  stage: 'stage',
  value: 'value',
  probability: 'probability',
  close_date: 'close date',
}

/** "a", "a and b", "a, b and c" */
function inWords(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** "Added", or "Changed stage, probability and close date" */
export function describeEntry(entry: HistoryEntry): string {
  if (entry.action === 'added') return 'Added'
  return `Changed ${inWords(entry.fields.map((field) => LABELS[field] ?? field.replaceAll('_', ' ')))}`
}
