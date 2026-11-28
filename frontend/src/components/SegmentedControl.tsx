import { ToggleGroup } from 'radix-ui'
import styles from './SegmentedControl.module.css'

type Props<T extends string> = {
  value: T
  onValueChange: (value: T) => void
  options: { value: T; label: string }[]
  'aria-label': string
  size?: 'normal' | 'small'
}

/** A row of choices where exactly one is on, as in mockup 4's period picker. */
export default function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  size = 'normal',
  ...aria
}: Props<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      value={value}
      // Clicking the one that's on would clear it, so that's ignored.
      onValueChange={(next) => next && onValueChange(next as T)}
      className={`${styles.root} ${size === 'small' ? styles.small : ''}`}
      {...aria}
    >
      {options.map((option) => (
        <ToggleGroup.Item key={option.value} value={option.value} className={styles.item}>
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
