import { toast } from 'sonner'
import ConfirmDelete from '@/components/ConfirmDelete'
import { useDeleteOrganization, useOrganizationDeletePreview } from '@/features/organizations/api'

type Props = {
  organization: { id: number; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Runs before anything is refetched, such as leaving the organization's page */
  onDeleted?: () => void
}

export default function DeleteOrganization({ organization, open, onOpenChange, onDeleted }: Props) {
  const preview = useOrganizationDeletePreview(organization.id, open)
  const remove = useDeleteOrganization(() => {
    onOpenChange(false)
    onDeleted?.()
    toast(`${organization.name} deleted.`)
  })
  return (
    <ConfirmDelete
      kind="organization"
      name={organization.name}
      counts={preview.data}
      open={open}
      onOpenChange={onOpenChange}
      pending={remove.isPending}
      onConfirm={() => remove.mutate(organization.id, { onError: () => toast("Couldn't delete. Try again.") })}
    />
  )
}
