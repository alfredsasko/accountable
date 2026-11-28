/** Today's date and the stages, from GET /api/meta. The frontend never takes
 *  today's date from the browser. */
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'

export type Meta = {
  today: string
  now: string
  quarter_start: string
  stages: { key: string; probability: number }[]
}

export function useMeta() {
  return useQuery({ queryKey: ['meta'], queryFn: () => api.get<Meta>('/meta'), staleTime: 60_000 })
}
