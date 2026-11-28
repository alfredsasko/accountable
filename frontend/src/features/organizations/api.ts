import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useSave } from '@/lib/mutations'
import type {
  Organization,
  OrganizationDeletePreview,
  OrganizationDetail,
  OrganizationInput,
} from '@/features/organizations/types'

export const organizationKeys = {
  all: ['organizations'] as const,
  one: (id: number) => ['organizations', id] as const,
  deletePreview: (id: number) => ['delete-preview', 'organization', id] as const,
}

export function useOrganizations() {
  return useQuery({ queryKey: organizationKeys.all, queryFn: () => api.get<Organization[]>('/organizations') })
}

export function useOrganization(id: number, enabled = true) {
  return useQuery({
    queryKey: organizationKeys.one(id),
    queryFn: () => api.get<OrganizationDetail>(`/organizations/${id}`),
    enabled,
  })
}

export function useOrganizationDeletePreview(id: number, enabled: boolean) {
  return useQuery({
    queryKey: organizationKeys.deletePreview(id),
    queryFn: () => api.get<OrganizationDeletePreview>(`/organizations/${id}/delete-preview`),
    enabled,
    gcTime: 0,
  })
}

export function useCreateOrganization(onSuccess?: (org: Organization) => void) {
  return useSave((input: OrganizationInput) => api.post<Organization>('/organizations', input), { onSuccess })
}

export function useUpdateOrganization(id: number, onSuccess?: (org: Organization) => void) {
  return useSave((input: OrganizationInput) => api.patch<Organization>(`/organizations/${id}`, input), { onSuccess })
}

export function useDeleteOrganization(onSuccess?: (id: number) => void) {
  return useSave((id: number) => api.delete(`/organizations/${id}`), {
    onSuccess: (_data, id) => onSuccess?.(id),
    removes: (id) => [organizationKeys.one(id), organizationKeys.deletePreview(id)],
  })
}
