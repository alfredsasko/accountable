/** Saving: after any save, everything on screen is fetched again (plan 2.1). */
import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query'
import type { ApiError } from '@/lib/api'

type Options<TData, TVars> = {
  /** Runs first, such as closing a dialog or leaving a deleted record's page. */
  onSuccess?: (data: TData, vars: TVars) => void
  /** Cached data to drop before refetching, such as a deleted record's. */
  removes?: (vars: TVars) => QueryKey[]
  onError?: (error: ApiError, vars: TVars) => void
}

export function useSave<TData, TVars = void>(
  save: (vars: TVars) => Promise<TData>,
  options: Options<TData, TVars> = {},
) {
  const queryClient = useQueryClient()
  return useMutation<TData, ApiError, TVars>({
    mutationFn: save,
    onSuccess: async (data, vars) => {
      options.onSuccess?.(data, vars)
      for (const queryKey of options.removes?.(vars) ?? []) queryClient.removeQueries({ queryKey })
      await queryClient.invalidateQueries()
    },
    onError: options.onError,
  })
}
