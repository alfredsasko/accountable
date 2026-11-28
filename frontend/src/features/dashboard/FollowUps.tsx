import { useState } from 'react'
import { Link } from 'react-router'
import { CircleAlert } from 'lucide-react'
import { toast } from 'sonner'
import Panel from '@/components/Panel'
import SegmentedControl from '@/components/SegmentedControl'
import { api } from '@/lib/api'
import { days } from '@/lib/format'
import { useSave } from '@/lib/mutations'
import type { Dashboard, FollowUpItem, FollowUpKey } from '@/features/dashboard/types'
import styles from './FollowUps.module.css'

const RANGES: { value: FollowUpKey; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
]

function Row({ item, today, onDone }: { item: FollowUpItem; today: string; onDone: (item: FollowUpItem) => void }) {
  const related = item.deal
    ? { to: `/deals/${item.deal.id}`, name: item.deal.name }
    : { to: `/contacts/${item.contact!.id}`, name: item.contact!.name }
  return (
    <li className={styles.row}>
      <input
        type="checkbox"
        className="check"
        aria-label={`Mark done: ${item.description}`}
        onChange={() => onDone(item)}
      />
      <div className={styles.text}>
        <div className={styles.description}>{item.description}</div>
        <Link to={related.to} className={styles.related}>
          {related.name}
        </Link>
      </div>
      {item.days_overdue !== null ? (
        <span className={styles.overdue}>{days(item.days_overdue)}</span>
      ) : item.follow_up_date === today ? (
        <span className={styles.today}>Today</span>
      ) : (
        <span className={`${styles.due} num`}>{item.follow_up_date}</span>
      )}
    </li>
  )
}

type Props = { data: Dashboard; range: FollowUpKey; onRangeChange: (range: FollowUpKey) => void }

/** Overdue follow-ups always, then the ones due by the end of the range picked. */
export default function FollowUps({ data, range, onRangeChange }: Props) {
  // A ticked row leaves the list at once.
  const [ticked, setTicked] = useState<Set<number>>(new Set())
  const done = useSave((item: FollowUpItem) => api.patch(`/activities/${item.id}`, { follow_up_done: true }), {
    onError: (_error, item) => {
      setTicked((previous) => new Set([...previous].filter((id) => id !== item.id)))
      toast("Couldn't save. Try again.")
    },
  })
  const markDone = (item: FollowUpItem) => {
    setTicked((previous) => new Set(previous).add(item.id))
    done.mutate(item)
  }

  const overdue = data.follow_ups.overdue.filter((i) => !ticked.has(i.id))
  const upcoming = data.follow_ups.upcoming.filter((i) => !ticked.has(i.id))
  const label = data.follow_ups.label

  return (
    <Panel title="Follow-ups" className={styles.panel}>
      <SegmentedControl
        aria-label="Follow-ups due by"
        size="small"
        value={range}
        onValueChange={onRangeChange}
        options={RANGES}
      />
      {overdue.length > 0 && (
        <section aria-label="Overdue">
          <h3 className={`${styles.group} ${styles.alert}`}>
            <CircleAlert size={14} aria-hidden="true" /> Overdue · {overdue.length}
          </h3>
          <ul className={styles.list}>
            {overdue.map((item) => (
              <Row key={item.id} item={item} today={data.today} onDone={markDone} />
            ))}
          </ul>
        </section>
      )}
      <section aria-label={label}>
        <h3 className={styles.group}>
          {label} · {upcoming.length}
        </h3>
        {upcoming.length > 0 ? (
          <ul className={styles.list}>
            {upcoming.map((item) => (
              <Row key={item.id} item={item} today={data.today} onDone={markDone} />
            ))}
          </ul>
        ) : (
          <p className={styles.empty}>No follow-ups {label.replace(/^Due/, 'due')}.</p>
        )}
      </section>
    </Panel>
  )
}
