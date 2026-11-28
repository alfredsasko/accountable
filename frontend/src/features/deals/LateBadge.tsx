import { CircleAlert } from 'lucide-react'
import { days } from '@/lib/format'
import styles from './LateBadge.module.css'

/** "Late · 5 days", for an open deal past its close date. */
export default function LateBadge({ daysLate, size = 'normal' }: { daysLate: number; size?: 'normal' | 'small' }) {
  return (
    <span className={`${styles.late} ${size === 'small' ? styles.small : ''}`}>
      <CircleAlert size={size === 'small' ? 12 : 14} aria-hidden="true" />
      Late · {days(daysLate)}
    </span>
  )
}
