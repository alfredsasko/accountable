import Dialog, { DialogActions } from '@/components/Dialog'
import Skeleton from '@/components/Skeleton'
import { count } from '@/lib/format'
import styles from './ConfirmDelete.module.css'

export type DeleteKind = 'organization' | 'contact' | 'deal'

export type DeleteCounts = {
  contacts?: number
  deals?: number
  activities?: number
  stage_changes?: number
}

function joined(parts: string[]): string {
  return parts.join(' and ')
}

/** Spec 2.4's wording, with the real counts. */
export function deleteMessage(kind: DeleteKind, name: string, counts: DeleteCounts): string {
  const sentences = [`Delete ${name}?`]
  if (kind === 'organization') {
    const kept = [
      counts.contacts ? count(counts.contacts, 'contact') : '',
      counts.deals ? count(counts.deals, 'deal') : '',
    ].filter(Boolean)
    if (kept.length) sentences.push(`Its ${joined(kept)} will be kept, with no organization.`)
  }
  if (kind === 'contact') {
    if (counts.deals) sentences.push(`Their ${count(counts.deals, 'deal')} will be kept, with no main contact.`)
    if (counts.activities)
      sentences.push(`Their ${count(counts.activities, 'activity', 'activities')} will be deleted.`)
  }
  if (kind === 'deal') {
    const removed = [
      counts.activities ? count(counts.activities, 'activity', 'activities') : '',
      counts.stage_changes ? count(counts.stage_changes, 'stage change') : '',
    ].filter(Boolean)
    if (removed.length) sentences.push(`Its ${joined(removed)} will be deleted.`)
  }
  sentences.push("This can't be undone.")
  return sentences.join(' ')
}

type Props = {
  kind: DeleteKind
  name: string
  /** From the delete preview. Undefined while it loads. */
  counts: DeleteCounts | undefined
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  pending?: boolean
}

/** Asks before deleting, and says what happens to the linked records. */
export default function ConfirmDelete({ kind, name, counts, open, onOpenChange, onConfirm, pending }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={`Delete ${kind}`} width={460}>
      {counts ? (
        <p className={styles.message}>{deleteMessage(kind, name, counts)}</p>
      ) : (
        <div className={styles.loading} role="status" aria-label="Loading">
          <Skeleton height={14} />
          <Skeleton height={14} width="70%" />
        </div>
      )}
      <DialogActions>
        <button type="button" className="btn btn-quiet" onClick={() => onOpenChange(false)}>
          Cancel
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={!counts || pending}>
          Delete {kind}
        </button>
      </DialogActions>
    </Dialog>
  )
}
