import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { useSave } from '@/lib/mutations'
import type { Contact, ContactDeletePreview, ContactDetail, ContactInput } from '@/features/contacts/types'

export const contactKeys = {
  all: ['contacts'] as const,
  one: (id: number) => ['contacts', id] as const,
  timeline: (id: number) => ['contacts', id, 'timeline'] as const,
  deletePreview: (id: number) => ['delete-preview', 'contact', id] as const,
}

export function useContacts() {
  return useQuery({ queryKey: contactKeys.all, queryFn: () => api.get<Contact[]>('/contacts') })
}

export function useContact(id: number, enabled = true) {
  return useQuery({ queryKey: contactKeys.one(id), queryFn: () => api.get<ContactDetail>(`/contacts/${id}`), enabled })
}

export function useContactDeletePreview(id: number, enabled: boolean) {
  return useQuery({
    queryKey: contactKeys.deletePreview(id),
    queryFn: () => api.get<ContactDeletePreview>(`/contacts/${id}/delete-preview`),
    enabled,
    gcTime: 0,
  })
}

export function useCreateContact(onSuccess?: (contact: Contact) => void) {
  return useSave((input: ContactInput) => api.post<Contact>('/contacts', input), { onSuccess })
}

export function useUpdateContact(id: number, onSuccess?: (contact: Contact) => void) {
  return useSave((input: ContactInput) => api.patch<Contact>(`/contacts/${id}`, input), { onSuccess })
}

export function useDeleteContact(onSuccess?: (id: number) => void) {
  return useSave((id: number) => api.delete(`/contacts/${id}`), {
    onSuccess: (_data, id) => onSuccess?.(id),
    removes: (id) => [contactKeys.one(id), contactKeys.deletePreview(id)],
  })
}
