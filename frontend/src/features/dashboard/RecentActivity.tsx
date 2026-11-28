import { Link } from 'react-router'
import Panel from '@/components/Panel'
import { formatDateTime } from '@/lib/format'
import { EntryIcon } from '@/features/activities/icons'
import type { TimelineEntry } from '@/features/activities/types'
import { stageName } from '@/features/deals/stages'
import styles from './RecentActivity.module.css'

/** The 10 latest activities and stage changes, newest first. */
export default function RecentActivity({ entries }: { entries: TimelineEntry[] }) {
  return (
    <Panel title="Recent activity" className={styles.panel}>
      <ol className={styles.list} aria-label="Recent activity">
        {entries.map((entry) => {
          const isActivity = entry.kind === 'activity'
          const record = entry.deal
            ? { to: `/deals/${entry.deal.id}`, name: entry.deal.name }
            : entry.contact
              ? { to: `/contacts/${entry.contact.id}`, name: entry.contact.name }
              : null
          return (
            <li key={`${entry.kind}-${entry.id}`} className={styles.row}>
              <EntryIcon type={isActivity ? entry.type : null} />
              <div className={styles.body}>
                <div className={styles.text}>
                  {isActivity
                    ? entry.description
                    : `Moved from ${stageName(entry.from_stage!)} to ${stageName(entry.to_stage!)}`}
                </div>
                <div className={styles.meta}>
                  {record && <Link to={record.to}>{record.name}</Link>}
                  {record && ' · '}
                  <span className="num">{formatDateTime(entry.at)}</span>
                </div>
              </div>
            </li>
          )
        })}
      </ol>
      {entries.length === 0 && <p className={styles.empty}>Nothing logged yet.</p>}
    </Panel>
  )
}
