import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { Dashboard, FollowUpKey, PeriodKey } from '@/features/dashboard/types'

export function useDashboard(period: PeriodKey, followUps: FollowUpKey) {
  return useQuery({
    queryKey: ['dashboard', period, followUps],
    queryFn: () => api.get<Dashboard>(`/dashboard?period=${period}&follow_ups=${followUps}`),
    // Switching a picker keeps the old figures on screen until the new ones arrive.
    placeholderData: keepPreviousData,
  })
}
