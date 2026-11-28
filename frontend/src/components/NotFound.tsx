import { Link } from 'react-router'
import EmptyState from '@/components/EmptyState'

/** For a record that doesn't exist, such as one deleted in another tab. */
export default function NotFound({ what, back, backLabel }: { what: string; back: string; backLabel: string }) {
  return (
    <EmptyState>
      This {what} doesn't exist. It may have been deleted.
      <br />
      <Link to={back} style={{ fontFamily: 'var(--sans)', fontSize: 14 }}>
        {backLabel}
      </Link>
    </EmptyState>
  )
}
