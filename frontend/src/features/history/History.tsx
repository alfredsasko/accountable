import Panel from '@/components/Panel'
import Skeleton from '@/components/Skeleton'
import { count, formatDateTime } from '@/lib/format'
import { personName } from '@/lib/people'
import { useHistory } from '@/features/history/api'
import { describeEntry } from '@/features/history/describe'
import type { RecordKind } from '@/features/history/types'
import styles from './History.module.css'

/** The record's history panel: every save that changed it, newest first, with who
 *  made it, then when it was added and by whom (records.md). */
export default function History({ kind, id, enabled = true }: { kind: RecordKind; id: number; enabled?: boolean }) {
  const history = useHistory(kind, id, enabled)
  const changes = history.data?.filter((entry) => entry.action === 'changed').length ?? 0
  return (
    <Panel title="History" aside={history.data ? (changes ? count(changes, 'change') : 'No changes') : undefined}>
      {history.isError ? (
        <p className={styles.message}>Couldn't load the history.</p>
      ) : !history.data ? (
        <div role="status" aria-label="Loading the history" className={styles.loading}>
          {[0, 1, 2].map((i) => (
            <div key={i} style={{ display: 'grid', gap: 6 }}>
              <Skeleton height={14} width="60%" />
              <Skeleton height={11} width="40%" />
            </div>
          ))}
        </div>
      ) : (
        <ol className={styles.list} aria-label="History">
          {history.data.map((entry, i) => (
            <li key={`${entry.at}-${i}`} className={styles.entry}>
              <p className={styles.text}>{describeEntry(entry)}</p>
              <p className={styles.meta}>
                <span className="num">{formatDateTime(entry.at)}</span> · {personName(entry.by)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  )
}
