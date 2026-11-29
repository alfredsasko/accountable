import { Moon, Sun } from 'lucide-react'
import { useMode } from '@/lib/mode'
import styles from './Shell.module.css'

/** Light or dark mode, at the bottom of the rail. It shows the mode it switches to (spec 2.2). */
export default function ModeToggle() {
  const [mode, setMode] = useMode()
  const next = mode === 'dark' ? 'light' : 'dark'
  const Icon = next === 'dark' ? Moon : Sun
  return (
    <button
      type="button"
      className={`${styles.link} ${styles.toggle}`}
      onClick={() => setMode(next)}
      aria-label={`Switch to ${next} mode`}
    >
      <Icon size={20} strokeWidth={2} aria-hidden="true" />
      <span>{next === 'dark' ? 'Dark' : 'Light'}</span>
    </button>
  )
}
