import Panel from '@/components/Panel'
import { count, money } from '@/lib/format'
import { OPEN_STAGES, stage } from '@/features/deals/stages'
import type { Board } from '@/features/pipeline/types'
import styles from './PipelineSummary.module.css'

type Props = { board: Board; shown: number; total: number; searching: boolean }

/** Open pipeline, expected revenue and late deals, with the split of the pipeline by stage. */
export default function PipelineSummary({ board, shown, total, searching }: Props) {
  const { summary } = board
  const open = board.columns.filter((c) => OPEN_STAGES.includes(c.stage))
  const share = (value: number) => (summary.open_value ? Math.round((100 * value) / summary.open_value) : 0)
  return (
    <>
      <Panel as="div" className={styles.strip} aria-label="Pipeline summary" role="group">
        <div>
          <div className={styles.label}>Open pipeline</div>
          <div className={`${styles.figure} num`} data-testid="open-pipeline">
            {money(summary.open_value)}
          </div>
        </div>
        <div>
          <div className={styles.label}>Expected revenue</div>
          <div className={`${styles.figure} num`} data-testid="expected-revenue">
            {money(summary.expected_revenue)}
          </div>
        </div>
        <div>
          <div className={styles.label}>Running late</div>
          <div className={`${styles.figure} num`} data-testid="running-late">
            {summary.late}
          </div>
        </div>
        <div className={styles.split}>
          <div className={styles.thin} role="img" aria-label="Open pipeline by stage">
            {open.map((c) => (
              <div
                key={c.stage}
                style={{ flex: c.value, background: stage(c.stage).fill }}
                title={`${stage(c.stage).name}: ${money(c.value)}`}
              />
            ))}
          </div>
          <div className={styles.legend}>
            {open.map((c) => (
              <span key={c.stage}>
                <i style={{ background: stage(c.stage).fill }} />
                {stage(c.stage).name} <span className="num">{share(c.value)}%</span>
              </span>
            ))}
          </div>
        </div>
      </Panel>
      {searching && (
        <p className={styles.showing} role="status">
          Showing {shown} of {count(total, 'deal')}. Totals include all of them.
        </p>
      )}
    </>
  )
}
