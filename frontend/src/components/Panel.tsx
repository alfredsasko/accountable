import type { HTMLAttributes, ReactNode } from 'react'
import styles from './Panel.module.css'

type Props = HTMLAttributes<HTMLElement> & {
  title?: ReactNode
  /** Small grey text on the right of the title */
  aside?: ReactNode
  as?: 'section' | 'div'
}

/** A panel in the `--panel` color, with 12px corners, no outline and no shadow. */
export default function Panel({ title, aside, children, className, as = 'section', ...rest }: Props) {
  const Tag = as
  return (
    <Tag className={`${styles.panel} ${className ?? ''}`} {...rest}>
      {(title || aside) && (
        <div className={styles.head}>
          {title && <h2 className={styles.title}>{title}</h2>}
          {aside && <span className={styles.aside}>{aside}</span>}
        </div>
      )}
      {children}
    </Tag>
  )
}
