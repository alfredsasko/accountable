import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { HistoryEntry, RecordKind } from '@/features/history/types'

const PATHS: Record<RecordKind, string> = { organization: 'organizations', contact: 'contacts', deal: 'deals' }

/** The record's history. It sits under the record's own key, so deleting the record drops it too. */
export function useHistory(kind: RecordKind, id: number, enabled = true) {
  const path = PATHS[kind]
  return useQuery({
    queryKey: [path, id, 'history'],
    queryFn: () => api.get<HistoryEntry[]>(`/${path}/${id}/history`),
    enabled,
  })
}
