import { toast } from 'sonner'
import { api } from '@/lib/api'
import { useSave } from '@/lib/mutations'
import { STAGES, stageChangeMessage, type StageKey } from '@/features/deals/stages'
import type { Deal, MoveResult } from '@/features/deals/types'
import styles from './StageBar.module.css'

/** Six steps with the current one filled. Clicking a step moves the deal there. */
export default function StageBar({ deal }: { deal: Deal }) {
  const move = useSave((stage: StageKey) => api.post<MoveResult>(`/deals/${deal.id}/move`, { stage, index: 0 }), {
    onSuccess: (result) =>
      toast(stageChangeMessage(result.deal.name, result.deal.stage, result.effects, result.deal.close_date)),
    onError: () => toast(`Couldn't move ${deal.name}. Try again.`),
  })
  const currentIndex = STAGES.findIndex((s) => s.key === deal.stage)
  const go = (stage: StageKey) => stage !== deal.stage && !move.isPending && move.mutate(stage)

  return (
    <div className={styles.wrap}>
      <ol className={styles.bar} aria-label="Stage">
        {STAGES.map((s, i) => {
          const current = s.key === deal.stage
          const passed = i < currentIndex && currentIndex < 4
          return (
            <li key={s.key}>
              <button
                type="button"
                className={`${styles.step} ${current ? styles.current : ''} ${passed ? styles.passed : ''}`}
                style={current ? { background: s.pill, color: s.pillText } : undefined}
                aria-current={current ? 'step' : undefined}
                onClick={() => go(s.key)}
              >
                {s.name}
              </button>
            </li>
          )
        })}
      </ol>
      <div className={styles.marks}>
        <button
          type="button"
          className="btn btn-primary"
          disabled={deal.stage === 'won' || move.isPending}
          onClick={() => go('won')}
        >
          Mark won
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          disabled={deal.stage === 'lost' || move.isPending}
          onClick={() => go('lost')}
        >
          Mark lost
        </button>
      </div>
    </div>
  )
}
