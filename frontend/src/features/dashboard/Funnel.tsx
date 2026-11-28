import Panel from '@/components/Panel'
import { count, money } from '@/lib/format'
import { stage } from '@/features/deals/stages'
import type { Dashboard } from '@/features/dashboard/types'
import styles from './Funnel.module.css'

/** Pipeline by stage: centered bars in the stage colors, widest for the biggest stage. */
export default function Funnel({ funnel }: { funnel: Dashboard['funnel'] }) {
  const max = Math.max(1, ...funnel.map((row) => row.value))
  return (
    <Panel title="Pipeline by stage" aside="Value of open deals in each stage">
      <ul className={styles.funnel} aria-label="Pipeline by stage">
        {funnel.map((row) => {
          const info = stage(row.stage)
          return (
            <li key={row.stage} className={styles.row} data-stage={row.stage}>
              <div className={styles.name}>
                {info.name}
                <small>
                  {count(row.count, 'deal')} · usually {row.probability}%
                </small>
              </div>
              <div className={styles.track}>
                <div
                  className={styles.bar}
                  style={{ width: `${(100 * row.value) / max}%`, background: info.fill }}
                  title={`${info.name}: ${money(row.value)}`}
                />
              </div>
              <div className={styles.figs}>
                <span className="num">{money(row.value)}</span>
                <small>
                  Expected <span className="num">{money(row.expected_revenue)}</span>
                </small>
              </div>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
}
