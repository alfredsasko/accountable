import type { ReactNode } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import styles from './RecordHeader.module.css'

type Props = {
  title: string
  /** Pills and badges beside the title */
  badges?: ReactNode
  /** A line of details under the title */
  details?: ReactNode
  notes?: string | null
  /** Who added and last changed the record */
  added?: ReactNode
  onEdit: () => void
  onDelete: () => void
}

/** The top of a record's page: its name and details, with Edit and Delete. */
export default function RecordHeader({ title, badges, details, notes, added, onEdit, onDelete }: Props) {
  return (
    <header className={styles.header}>
      <div className={styles.main}>
        <div className={styles.titleRow}>
          <h1 className={styles.title}>{title}</h1>
          {badges}
        </div>
        {details && <div className={styles.details}>{details}</div>}
        {added}
        {notes && <p className={styles.notes}>{notes}</p>}
      </div>
      <div className={styles.actions}>
        <button type="button" className="btn" onClick={onEdit}>
          <Pencil size={14} aria-hidden="true" />
          Edit
        </button>
        <button type="button" className="btn" onClick={onDelete}>
          <Trash2 size={14} aria-hidden="true" />
          Delete
        </button>
      </div>
    </header>
  )
}

/** One item in the details line, such as an industry or a link. */
export function Detail({ children }: { children: ReactNode }) {
  return <span className={styles.detail}>{children}</span>
}
