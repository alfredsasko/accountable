import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import PageHeader from '@/components/PageHeader'
import Skeleton, { Loading, SkeletonPanel } from '@/components/Skeleton'
import { count } from '@/lib/format'
import { useMeta } from '@/lib/meta'
import DealForm from '@/features/deals/DealForm'
import { STAGES, type StageKey } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import Board, { dealMatches } from '@/features/pipeline/Board'
import { shownOnBoard } from '@/features/pipeline/board'
import PipelineSummary from '@/features/pipeline/PipelineSummary'
import { useBoard } from '@/features/pipeline/api'
import styles from './PipelinePage.module.css'

export default function PipelinePage() {
  const board = useBoard()
  const meta = useMeta()
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const [adding, setAdding] = useState<StageKey | null>(null)

  const setQuery = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    setParams(next, { replace: true })
  }

  // A deal added at Won or Lost with a close date outside this quarter isn't on
  // the board, so say where it went instead of leaving the column unchanged.
  const added = (deal: Deal) => {
    const quarterStart = board.data?.quarter_start
    if (quarterStart && !shownOnBoard(deal.stage, deal.close_date, quarterStart)) {
      toast(`${deal.name} saved. It closed outside this quarter, so it's in Deals, not on the Pipeline.`)
    }
  }

  const all = board.data?.columns.flatMap((c) => c.deals) ?? []
  const shown = all.filter((d) => dealMatches(d, query)).length

  return (
    <div className={styles.page}>
      <PageHeader title="Pipeline" chip={board.data ? count(board.data.summary.open_count, 'open deal') : undefined}>
        <label className="search">
          <Search size={15} aria-hidden="true" />
          <span className="visually-hidden">Search deals</span>
          <input
            className="input"
            type="search"
            placeholder="Search deals"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button type="button" className="btn btn-primary" onClick={() => setAdding('new')}>
          <Plus size={15} aria-hidden="true" />
          New deal
        </button>
      </PageHeader>

      {board.data && meta.data ? (
        <>
          <PipelineSummary board={board.data} shown={shown} total={all.length} searching={query.trim() !== ''} />
          <Board board={board.data} query={query} today={meta.data.today} onAdd={setAdding} />
        </>
      ) : (
        <Loading label="Loading the pipeline">
          <SkeletonPanel height={70} className={styles.skeletonStrip} />
          <div className={styles.skeletonBoard}>
            {STAGES.map((s) => (
              <div key={s.key} className={styles.skeletonColumn} style={{ background: s.tint }}>
                <Skeleton height={22} width="60%" />
                <Skeleton height={16} width="45%" />
                {[0, 1, 2, 3].map((i) => (
                  <SkeletonPanel key={i} height={72} />
                ))}
              </div>
            ))}
          </div>
        </Loading>
      )}

      <DealForm
        open={adding !== null}
        onOpenChange={(open) => !open && setAdding(null)}
        initialStage={adding ?? 'new'}
        onSaved={added}
      />
    </div>
  )
}
