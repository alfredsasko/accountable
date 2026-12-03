import { useState } from 'react'
import { Link } from 'react-router'
import { DropdownMenu } from 'radix-ui'
import { Ellipsis } from 'lucide-react'
import { toast } from 'sonner'
import Dialog, { DialogActions } from '@/components/Dialog'
import EmptyState from '@/components/EmptyState'
import Skeleton from '@/components/Skeleton'
import { formatDateTime } from '@/lib/format'
import { personName } from '@/lib/people'
import { stageName } from '@/features/deals/stages'
import { EntryIcon } from '@/features/activities/icons'
import ActivityForm from '@/features/activities/ActivityForm'
import { useDeleteActivity, useUpdateActivity } from '@/features/activities/api'
import type { TimelineEntry } from '@/features/activities/types'
import styles from './Timeline.module.css'

type Props = {
  entries: TimelineEntry[] | undefined
  /** On a contact's timeline, deal entries are labeled with the deal. */
  showDeal?: boolean
}

function FollowUp({ entry }: { entry: TimelineEntry }) {
  const update = useUpdateActivity()
  // Ticks at once, and goes back if the save fails.
  const saved = !!entry.follow_up_done
  const [done, setDone] = useState(saved)
  // A refetch that brings a new saved value replaces the ticked one.
  const [lastSaved, setLastSaved] = useState(saved)
  if (saved !== lastSaved) {
    setLastSaved(saved)
    setDone(saved)
  }
  return (
    <label className={`${styles.followUp} ${done ? styles.done : ''}`}>
      <input
        type="checkbox"
        className="check"
        checked={done}
        onChange={() => {
          setDone(!done)
          update.mutate(
            { id: entry.id, follow_up_done: !done },
            {
              onError: () => {
                setDone(done)
                toast("Couldn't save. Try again.")
              },
            },
          )
        }}
      />
      <span>
        Follow up <span className="num">{entry.follow_up_date}</span>
        {done ? ', done' : ''}
      </span>
    </label>
  )
}

function Entry({
  entry,
  showDeal,
  onEdit,
  onDelete,
}: {
  entry: TimelineEntry
  showDeal: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const isActivity = entry.kind === 'activity'
  return (
    <li className={styles.entry} data-kind={entry.kind}>
      <EntryIcon type={isActivity ? entry.type : null} />
      <div className={styles.body}>
        <p className={styles.text}>
          {isActivity
            ? entry.description
            : `Moved from ${stageName(entry.from_stage!)} to ${stageName(entry.to_stage!)}`}
        </p>
        <p className={styles.meta}>
          <span className="num">{formatDateTime(entry.at)}</span>
          {isActivity
            ? ` · ${personName(entry.created_by ?? null)}`
            : entry.created_by && ` · ${entry.created_by.name}`}
          {showDeal && entry.deal && (
            <>
              {' · on deal: '}
              <Link to={`/deals/${entry.deal.id}`}>{entry.deal.name}</Link>
            </>
          )}
        </p>
        {isActivity && entry.follow_up_date && <FollowUp entry={entry} />}
      </div>
      {isActivity && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger className="icon-btn" aria-label={`Actions for ${entry.description}`}>
            <Ellipsis size={16} aria-hidden="true" />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content className={styles.menu} align="end" sideOffset={4}>
              <DropdownMenu.Item className={styles.menuItem} onSelect={onEdit}>
                Edit
              </DropdownMenu.Item>
              <DropdownMenu.Item className={`${styles.menuItem} ${styles.danger}`} onSelect={onDelete}>
                Delete
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </li>
  )
}

/** Activities and stage changes, newest first. */
export default function Timeline({ entries, showDeal = false }: Props) {
  const [editing, setEditing] = useState<TimelineEntry | null>(null)
  const [deleting, setDeleting] = useState<TimelineEntry | null>(null)
  const remove = useDeleteActivity(() => {
    setDeleting(null)
    toast('Activity deleted.')
  })

  if (!entries) {
    return (
      <div role="status" aria-label="Loading the timeline" className={styles.loading}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={styles.skeletonRow}>
            <Skeleton width={32} height={32} style={{ borderRadius: 999 }} />
            <div style={{ flex: 1, display: 'grid', gap: 6 }}>
              <Skeleton height={14} width="70%" />
              <Skeleton height={11} width="30%" />
            </div>
          </div>
        ))}
      </div>
    )
  }
  if (entries.length === 0) return <EmptyState compact>No activity yet. Log the first one above.</EmptyState>

  return (
    <>
      <ol className={styles.list} aria-label="Timeline">
        {entries.map((entry) => (
          <Entry
            key={`${entry.kind}-${entry.id}`}
            entry={entry}
            showDeal={showDeal}
            onEdit={() => setEditing(entry)}
            onDelete={() => setDeleting(entry)}
          />
        ))}
      </ol>
      {editing && <ActivityForm entry={editing} open onOpenChange={(open) => !open && setEditing(null)} />}
      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete activity"
        width={420}
      >
        <p>Delete this activity? This can't be undone.</p>
        <DialogActions>
          <button type="button" className="btn btn-quiet" onClick={() => setDeleting(null)}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={remove.isPending}
            onClick={() =>
              deleting && remove.mutate(deleting.id, { onError: () => toast("Couldn't delete. Try again.") })
            }
          >
            Delete activity
          </button>
        </DialogActions>
      </Dialog>
    </>
  )
}
