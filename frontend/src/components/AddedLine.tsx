import { formatDate } from '@/lib/format'
import { personName, type Authored } from '@/lib/people'
import styles from './AddedLine.module.css'

/** "Added 2026-11-19 by Jane Park · Changed 2026-12-01 by Sam Lee", under a record's
 *  header. The second part shows only once the record has been changed. */
export default function AddedLine({ record }: { record: Authored }) {
  // Times are kept to the second, so a change by someone else in the same second
  // as the record was added still counts.
  const changed = record.updated_at !== record.created_at || record.updated_by?.id !== record.created_by?.id
  return (
    <p className={styles.line}>
      Added <span className="num">{formatDate(new Date(record.created_at))}</span> by {personName(record.created_by)}
      {changed && (
        <>
          {' · '}Changed <span className="num">{formatDate(new Date(record.updated_at))}</span> by{' '}
          {personName(record.updated_by)}
        </>
      )}
    </p>
  )
}
