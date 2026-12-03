import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { SearchResults } from './types'

/** Records whose name contains the text. Each text has its own cache entry, so a
 *  slow answer to an older text never shows, and the last results stay on screen
 *  until the new ones arrive. */
export function useSearch(text: string) {
  const q = text.trim()
  return useQuery({
    queryKey: ['search', q],
    queryFn: () => api.get<SearchResults>(`/search?q=${encodeURIComponent(q)}`),
    enabled: q !== '',
    placeholderData: keepPreviousData,
  })
}
