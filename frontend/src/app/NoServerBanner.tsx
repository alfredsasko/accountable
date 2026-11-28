import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { WifiOff } from 'lucide-react'
import { onUnreachable } from '@/lib/api'
import styles from './NoServerBanner.module.css'

/** Shows when a call can't reach the server. Checks /api/meta every 5 seconds
 *  and goes away by itself once the server answers. */
export default function NoServerBanner() {
  const [down, setDown] = useState(false)
  const queryClient = useQueryClient()

  useEffect(() => onUnreachable(() => setDown(true)), [])

  useEffect(() => {
    if (!down) return
    let stopped = false
    const check = async () => {
      try {
        const response = await fetch('/api/meta')
        if (response.ok && !stopped) {
          setDown(false)
          await queryClient.resetQueries()
        }
      } catch {
        // Still down. The next check is in 5 seconds.
      }
    }
    const timer = window.setInterval(check, 5000)
    return () => {
      stopped = true
      window.clearInterval(timer)
    }
  }, [down, queryClient])

  if (!down) return null
  return (
    <div className={styles.banner} role="alert">
      <WifiOff size={18} aria-hidden="true" />
      <span>
        Can't reach Accountable. Check that <code>npm run dev</code> is still running, then refresh.
      </span>
    </div>
  )
}
