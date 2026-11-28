import type { ReactNode } from 'react'
import styles from './EmptyState.module.css'

/** A short message where there's nothing to show yet. */
export default function EmptyState({ children, compact = false }: { children: ReactNode; compact?: boolean }) {
  return <p className={`${styles.empty} ${compact ? styles.compact : ''}`}>{children}</p>
}
