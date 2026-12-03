import { QueryClient } from '@tanstack/react-query'
import { isWorthRetrying } from '@/lib/api'

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Three retries with growing gaps, but not for answers like 404 that won't change.
        retry: (failures, error) => failures < 3 && isWorthRetrying(error),
        retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
        // Others' changes show when a page opens or after any save (spec app.md), not on focus.
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false },
    },
  })
}

export const queryClient = makeQueryClient()
