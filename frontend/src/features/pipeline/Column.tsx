import { Link } from 'react-router'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { Plus } from 'lucide-react'
import { money } from '@/lib/format'
import StagePill from '@/features/deals/StagePill'
import { CLOSED_STAGES, stage as stageInfo, type StageKey } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import DealCard from '@/features/pipeline/DealCard'
import type { BoardColumn } from '@/features/pipeline/types'
import styles from './Column.module.css'

type Props = {
  column: BoardColumn
  /** The cards on show, in order */
  deals: Deal[]
  onAdd: (stage: StageKey) => void
}

export const columnId = (stage: StageKey) => `column:${stage}`

/** One stage: its header with the totals, and its cards, which scroll on their own. */
export default function Column({ column, deals, onAdd }: Props) {
  const info = stageInfo(column.stage)
  const closed = CLOSED_STAGES.includes(column.stage)
  const { setNodeRef } = useDroppable({ id: columnId(column.stage) })

  return (
    <section
      className={`${styles.column} ${closed ? styles.closed : ''}`}
      style={{ background: info.tint }}
      aria-label={info.name}
      data-stage={column.stage}
    >
      <header className={styles.head}>
        <div className={styles.title}>
          <StagePill stageKey={column.stage} />
          <span className={`${styles.count} num`} aria-label={`${column.count} deals`}>
            {column.count}
          </span>
          <button
            type="button"
            className={styles.add}
            aria-label={`Add a deal at ${info.name}`}
            onClick={() => onAdd(column.stage)}
          >
            <Plus size={14} aria-hidden="true" />
          </button>
        </div>
        <div className={`${styles.money} num`} data-testid="column-value">
          {money(column.value)}
        </div>
        <div className={styles.exp}>
          {closed ? (
            'This quarter'
          ) : (
            <>
              Expected{' '}
              <span className="num" data-testid="column-expected">
                {money(column.expected_revenue)}
              </span>
            </>
          )}
        </div>
      </header>
      <SortableContext items={deals.map((d) => d.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={styles.cards}>
          {deals.map((deal) => (
            <DealCard key={deal.id} deal={deal} />
          ))}
          {closed && (
            <Link className={styles.seeAll} to={`/deals?q=${info.name}`}>
              See all in Deals
            </Link>
          )}
        </div>
      </SortableContext>
    </section>
  )
}
