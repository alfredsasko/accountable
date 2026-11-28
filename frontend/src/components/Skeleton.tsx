import type { CSSProperties, ReactNode } from 'react'
import styles from './Skeleton.module.css'

type Props = {
  width?: CSSProperties['width']
  height?: CSSProperties['height']
  className?: string
  style?: CSSProperties
}

/** A pale block in the shape of what's loading. */
export default function Skeleton({ width = '100%', height = 16, className, style }: Props) {
  return <div className={`${styles.block} ${className ?? ''}`} style={{ width, height, ...style }} aria-hidden="true" />
}

/** A panel-shaped placeholder. */
export function SkeletonPanel({ height = 120, className }: { height?: CSSProperties['height']; className?: string }) {
  return <div className={`${styles.panel} ${className ?? ''}`} style={{ height }} aria-hidden="true" />
}

/** Marks a region as loading for screen readers. */
export function Loading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-label={label} aria-busy="true">
      {children}
    </div>
  )
}
