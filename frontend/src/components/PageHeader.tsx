import type { ReactNode } from 'react'
import styles from './PageHeader.module.css'

type Props = {
  title: string
  /** Shown in a small chip after the title, such as "39 open deals" */
  chip?: ReactNode
  /** Actions on the right */
  children?: ReactNode
}

/** Each page opens with this row: the title on the left, its actions on the right. */
export default function PageHeader({ title, chip, children }: Props) {
  return (
    <header className={styles.header}>
      <h1 className={styles.title}>{title}</h1>
      {chip !== undefined && <span className={`${styles.chip} num`}>{chip}</span>}
      {children && <div className={styles.actions}>{children}</div>}
    </header>
  )
}
