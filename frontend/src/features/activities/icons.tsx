import { ArrowRight, Mail, Phone, StickyNote } from 'lucide-react'
import type { ActivityType } from '@/features/activities/types'
import styles from './icons.module.css'

const ICONS = { note: StickyNote, call: Phone, email: Mail }
export const TYPE_NAMES: Record<ActivityType, string> = { note: 'Note', call: 'Call', email: 'Email' }

/** A round icon for an activity's type, or a Sea Green one for a stage change. */
export function EntryIcon({ type }: { type: ActivityType | null }) {
  const Icon = type ? ICONS[type] : ArrowRight
  return (
    <span className={`${styles.icon} ${type ? '' : styles.stage}`} aria-hidden="true">
      <Icon size={15} />
    </span>
  )
}
