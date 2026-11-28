import { stage, type StageKey } from '@/features/deals/stages'
import styles from './StagePill.module.css'

export default function StagePill({ stageKey }: { stageKey: StageKey }) {
  const s = stage(stageKey)
  return (
    <span className={styles.pill} style={{ background: s.pill, color: s.pillText }}>
      {s.name}
    </span>
  )
}
