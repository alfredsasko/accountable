import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useSave } from '@/lib/mutations'
import type { Deal, DealDeletePreview, DealInput, DealSaved } from '@/features/deals/types'

export const dealKeys = {
  all: ['deals'] as const,
  one: (id: number) => ['deals', id] as const,
  timeline: (id: number) => ['deals', id, 'timeline'] as const,
  deletePreview: (id: number) => ['delete-preview', 'deal', id] as const,
}

export function useDeals() {
  return useQuery({ queryKey: dealKeys.all, queryFn: () => api.get<Deal[]>('/deals') })
}

export function useDeal(id: number, enabled = true) {
  return useQuery({ queryKey: dealKeys.one(id), queryFn: () => api.get<Deal>(`/deals/${id}`), enabled })
}

export function useDealDeletePreview(id: number, enabled: boolean) {
  return useQuery({
    queryKey: dealKeys.deletePreview(id),
    queryFn: () => api.get<DealDeletePreview>(`/deals/${id}/delete-preview`),
    enabled,
    gcTime: 0,
  })
}

export function useCreateDeal(onSuccess?: (deal: Deal) => void) {
  return useSave((input: DealInput) => api.post<Deal>('/deals', input), { onSuccess })
}

export function useUpdateDeal(id: number, onSuccess?: (deal: DealSaved) => void) {
  return useSave((input: Partial<DealInput>) => api.patch<DealSaved>(`/deals/${id}`, input), { onSuccess })
}

export function useDeleteDeal(onSuccess?: (id: number) => void) {
  return useSave((id: number) => api.delete(`/deals/${id}`), {
    onSuccess: (_data, id) => onSuccess?.(id),
    removes: (id) => [dealKeys.one(id), dealKeys.deletePreview(id)],
  })
}
