import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useSave } from '@/lib/mutations'
import type { ActivityInput, TimelineEntry } from '@/features/activities/types'

export function useTimeline(subject: { dealId?: number; contactId?: number }, enabled = true) {
  const path = subject.dealId ? `/deals/${subject.dealId}/timeline` : `/contacts/${subject.contactId}/timeline`
  const key = subject.dealId ? ['deals', subject.dealId, 'timeline'] : ['contacts', subject.contactId, 'timeline']
  return useQuery({ queryKey: key, queryFn: () => api.get<TimelineEntry[]>(path), enabled })
}

export function useLogActivity(onSuccess?: () => void) {
  return useSave((input: ActivityInput) => api.post('/activities', input), { onSuccess })
}

export function useUpdateActivity(onSuccess?: () => void) {
  return useSave(
    ({ id, ...changes }: Partial<ActivityInput> & { id: number }) => api.patch(`/activities/${id}`, changes),
    {
      onSuccess,
    },
  )
}

export function useDeleteActivity(onSuccess?: () => void) {
  return useSave((id: number) => api.delete(`/activities/${id}`), { onSuccess })
}
