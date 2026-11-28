import { toast } from 'sonner'
import ConfirmDelete from '@/components/ConfirmDelete'
import { useDealDeletePreview, useDeleteDeal } from '@/features/deals/api'

type Props = {
  deal: { id: number; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Runs before anything is refetched, such as leaving the deal's page */
  onDeleted?: () => void
}

export default function DeleteDeal({ deal, open, onOpenChange, onDeleted }: Props) {
  const preview = useDealDeletePreview(deal.id, open)
  const remove = useDeleteDeal(() => {
    onOpenChange(false)
    onDeleted?.()
    toast(`${deal.name} deleted.`)
  })
  return (
    <ConfirmDelete
      kind="deal"
      name={deal.name}
      counts={preview.data}
      open={open}
      onOpenChange={onOpenChange}
      pending={remove.isPending}
      onConfirm={() => remove.mutate(deal.id, { onError: () => toast("Couldn't delete. Try again.") })}
    />
  )
}
