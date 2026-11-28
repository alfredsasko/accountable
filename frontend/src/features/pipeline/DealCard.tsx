import type { CSSProperties, KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Pencil } from 'lucide-react'
import { money, percent } from '@/lib/format'
import LateBadge from '@/features/deals/LateBadge'
import { CLOSED_STAGES } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import styles from './DealCard.module.css'

/** What a card shows. Open deals show more than won and lost ones. */
export function DealCardBody({ deal }: { deal: Deal }) {
  if (CLOSED_STAGES.includes(deal.stage)) {
    return (
      <>
        <div className={styles.name}>{deal.name}</div>
        <div className={styles.row}>
          <span className={`${styles.value} num`}>{money(deal.value)}</span>
          <span className={`${styles.date} num`}>{deal.close_date}</span>
        </div>
      </>
    )
  }
  return (
    <>
      <div className={styles.name}>{deal.name}</div>
      <div className={styles.org}>{deal.organization?.name ?? 'No organization'}</div>
      <div className={styles.row}>
        <span className={`${styles.value} num`}>{money(deal.value)}</span>
        {deal.set_by_hand ? (
          <span className={`${styles.prob} ${styles.hand} num`} title="Set by hand">
            <Pencil size={10} strokeWidth={2.5} aria-hidden="true" />
            <span className="visually-hidden">Set by hand: </span>
            {percent(deal.probability)}
          </span>
        ) : (
          <span className={`${styles.prob} num`}>{percent(deal.probability)}</span>
        )}
        <span className={`${styles.date} num`}>{deal.close_date ?? ''}</span>
      </div>
      {deal.days_late !== null && (
        <div className={styles.late}>
          <LateBadge daysLate={deal.days_late} size="small" />
        </div>
      )}
    </>
  )
}

/** The card as it's lifted while dragging. */
export function LiftedCard({ deal }: { deal: Deal }) {
  return (
    <div className={`${styles.card} ${styles.lifted}`}>
      <DealCardBody deal={deal} />
    </div>
  )
}

/** A card on the board: drag it with the mouse or the keyboard, or click to open the deal. */
export default function DealCard({ deal }: { deal: Deal }) {
  const navigate = useNavigate()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: deal.id })
  const style: CSSProperties = { transform: CSS.Translate.toString(transform), transition }
  const open = () => navigate(`/deals/${deal.id}`)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    listeners?.onKeyDown?.(event)
    if (event.key === 'Enter' && !isDragging && !event.defaultPrevented) open()
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${styles.card} ${isDragging ? styles.gap : ''}`}
      data-deal-id={deal.id}
      {...attributes}
      // dnd-kit's attributes set these too; stated here so the card's role is plain to see.
      role="button"
      tabIndex={0}
      {...listeners}
      onKeyDown={onKeyDown}
      onClick={open}
    >
      <DealCardBody deal={deal} />
    </div>
  )
}
