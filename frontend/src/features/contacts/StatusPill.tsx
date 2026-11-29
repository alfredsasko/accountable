import styles from './StatusPill.module.css'

export type Status = 'lead' | 'qualified' | 'customer'

export const STATUSES: { key: Status; name: string; fill: string; text: string }[] = [
  { key: 'lead', name: 'Lead', fill: 'var(--quiet)', text: 'var(--quiet-text)' },
  { key: 'qualified', name: 'Qualified', fill: 'var(--marigold)', text: 'var(--midnight)' },
  { key: 'customer', name: 'Customer', fill: 'var(--sea-green)', text: 'var(--midnight)' },
]

export function statusName(status: Status): string {
  return STATUSES.find((s) => s.key === status)?.name ?? status
}

export default function StatusPill({ status }: { status: Status }) {
  const s = STATUSES.find((x) => x.key === status)!
  return (
    <span className={styles.pill} style={{ background: s.fill, color: s.text }}>
      {s.name}
    </span>
  )
}
