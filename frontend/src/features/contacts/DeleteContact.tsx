import { toast } from 'sonner'
import ConfirmDelete from '@/components/ConfirmDelete'
import { useContactDeletePreview, useDeleteContact } from '@/features/contacts/api'

type Props = {
  contact: { id: number; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Runs before anything is refetched, such as leaving the contact's page */
  onDeleted?: () => void
}

export default function DeleteContact({ contact, open, onOpenChange, onDeleted }: Props) {
  const preview = useContactDeletePreview(contact.id, open)
  const remove = useDeleteContact(() => {
    onOpenChange(false)
    onDeleted?.()
    toast(`${contact.name} deleted.`)
  })
  return (
    <ConfirmDelete
      kind="contact"
      name={contact.name}
      counts={preview.data}
      open={open}
      onOpenChange={onOpenChange}
      pending={remove.isPending}
      onConfirm={() => remove.mutate(contact.id, { onError: () => toast("Couldn't delete. Try again.") })}
    />
  )
}
