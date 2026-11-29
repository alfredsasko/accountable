import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import StatusPill from '@/features/contacts/StatusPill'

describe('StatusPill', () => {
  // Lead's text changes with the mode (Midnight on Sea Mist, Sea Mist on grey),
  // so each status names its own text color.
  it.each([
    ['lead', 'Lead', 'var(--quiet)', 'var(--quiet-text)'],
    ['qualified', 'Qualified', 'var(--marigold)', 'var(--midnight)'],
    ['customer', 'Customer', 'var(--sea-green)', 'var(--midnight)'],
  ] as const)('shows %s with its fill and text color', (status, name, fill, text) => {
    render(<StatusPill status={status} />)
    const pill = screen.getByText(name)
    expect(pill.style.background).toBe(fill)
    expect(pill.style.color).toBe(text)
  })
})
