import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Greeting, { greetingFor } from '@/features/dashboard/Greeting'

describe('greeting', () => {
  it('says morning, afternoon and evening, at their boundaries', () => {
    expect(greetingFor(0)).toBe('Good morning')
    expect(greetingFor(11)).toBe('Good morning')
    expect(greetingFor(12)).toBe('Good afternoon')
    expect(greetingFor(17)).toBe('Good afternoon')
    expect(greetingFor(18)).toBe('Good evening')
    expect(greetingFor(23)).toBe('Good evening')
  })

  it('shows the weekday and date in capitals, then the greeting', () => {
    render(<Greeting today="2026-11-19" now={new Date(2026, 10, 19, 11, 59)} />)
    expect(screen.getByText('THURSDAY 2026-11-19')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Good morning' })).toBeInTheDocument()
  })

  it('switches at noon and at six in the evening', () => {
    const { rerender } = render(<Greeting today="2026-11-19" now={new Date(2026, 10, 19, 12, 0)} />)
    expect(screen.getByRole('heading')).toHaveTextContent('Good afternoon')
    rerender(<Greeting today="2026-11-19" now={new Date(2026, 10, 19, 18, 0)} />)
    expect(screen.getByRole('heading')).toHaveTextContent('Good evening')
  })
})
