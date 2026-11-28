import { weekday } from '@/lib/format'
import styles from './Greeting.module.css'

/** "Good morning" before 12, "Good afternoon" before 18, and "Good evening" after. */
export function greetingFor(hour: number): string {
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

/** The weekday and date from the server, and a greeting from the browser's clock. */
export default function Greeting({ today, now = new Date() }: { today: string; now?: Date }) {
  return (
    <div className={styles.greeting}>
      <div className={`${styles.eyebrow} num`}>
        {weekday(today)} {today}
      </div>
      <h1 className={styles.title}>{greetingFor(now.getHours())}</h1>
    </div>
  )
}
