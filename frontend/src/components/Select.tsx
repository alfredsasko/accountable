import { Select as Radix } from 'radix-ui'
import { Check, ChevronDown } from 'lucide-react'
import styles from './Select.module.css'

export type Option = { value: string; label: string }
export type OptionGroup = { label: string; options: Option[] }

type Props = {
  id?: string
  value: string
  onValueChange: (value: string) => void
  options?: Option[]
  groups?: OptionGroup[]
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  'aria-label'?: string
  'aria-describedby'?: string
}

/** A select box. Radix doesn't allow an empty value on an option, so callers use a
 *  word such as "none". An empty value on the box itself shows the placeholder, and
 *  keeps the box controlled, so React doesn't warn when a value is chosen. */
export default function Select({
  id,
  value,
  onValueChange,
  options,
  groups,
  placeholder,
  disabled,
  invalid,
  ...aria
}: Props) {
  const item = (option: Option) => (
    <Radix.Item key={option.value} value={option.value} className={styles.item}>
      <Radix.ItemText>{option.label}</Radix.ItemText>
      <Radix.ItemIndicator className={styles.indicator}>
        <Check size={14} />
      </Radix.ItemIndicator>
    </Radix.Item>
  )
  return (
    <Radix.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <Radix.Trigger id={id} className={`input ${styles.trigger}`} aria-invalid={invalid || undefined} {...aria}>
        <Radix.Value placeholder={placeholder} />
        <Radix.Icon className={styles.icon}>
          <ChevronDown size={16} />
        </Radix.Icon>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Content className={styles.content} position="popper" sideOffset={4}>
          <Radix.Viewport className={styles.viewport}>
            {options?.map(item)}
            {groups?.map((group, i) =>
              group.options.length ? (
                <Radix.Group key={group.label || i}>
                  {i > 0 && <Radix.Separator className={styles.separator} />}
                  {group.label && <Radix.Label className={styles.label}>{group.label}</Radix.Label>}
                  {group.options.map(item)}
                </Radix.Group>
              ) : null,
            )}
          </Radix.Viewport>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  )
}
