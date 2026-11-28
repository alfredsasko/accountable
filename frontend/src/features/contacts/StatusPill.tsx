import styles from './StatusPill.module.css'

export type Status = 'lead' | 'qualified' | 'customer'

export const STATUSES: { key: Status; name: string; fill: string }[] = [
  { key: 'lead', name: 'Lead', fill: 'var(--sea-mist)' },
  { key: 'qualified', name: 'Qualified', fill: 'var(--marigold)' },
  { key: 'customer', name: 'Customer', fill: 'var(--sea-green)' },
]

export function statusName(status: Status): string {
  return STATUSES.find((s) => s.key === status)?.name ?? status
}

export default function StatusPill({ status }: { status: Status }) {
  const s = STATUSES.find((x) => x.key === status)!
  return (
    <span className={styles.pill} style={{ background: s.fill }}>
      {s.name}
    </span>
  )
}
