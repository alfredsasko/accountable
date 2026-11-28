import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import SegmentedControl from '@/components/SegmentedControl'

type Period = 'month' | 'quarter' | 'year'
const OPTIONS: { value: Period; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
]

function Picker({ onChange, size }: { onChange: (value: Period) => void; size?: 'normal' | 'small' }) {
  const [value, setValue] = useState<Period>('quarter')
  return (
    <SegmentedControl
      aria-label="Period"
      value={value}
      options={OPTIONS}
      size={size}
      onValueChange={(next) => {
        setValue(next)
        onChange(next)
      }}
    />
  )
}

const option = (name: string) => screen.getByRole('radio', { name })

describe('SegmentedControl', () => {
  it('shows the choices with the current one on', () => {
    render(<Picker onChange={() => {}} />)
    expect(screen.getByRole('radiogroup', { name: 'Period' })).toBeInTheDocument()
    expect(option('Quarter')).toHaveAttribute('aria-checked', 'true')
    expect(option('Month')).toHaveAttribute('aria-checked', 'false')
  })

  it('switches to another choice', async () => {
    const onChange = vi.fn()
    render(<Picker onChange={onChange} size="small" />)
    await userEvent.click(option('Year'))
    expect(onChange).toHaveBeenCalledWith('year')
    expect(option('Year')).toHaveAttribute('aria-checked', 'true')
    expect(option('Quarter')).toHaveAttribute('aria-checked', 'false')
  })

  it('keeps the current choice on when it is clicked again', async () => {
    const onChange = vi.fn()
    render(<Picker onChange={onChange} />)
    await userEvent.click(option('Quarter'))
    expect(onChange).not.toHaveBeenCalled()
    expect(option('Quarter')).toHaveAttribute('aria-checked', 'true')
  })
})
