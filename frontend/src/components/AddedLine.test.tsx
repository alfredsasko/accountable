import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AddedLine from '@/components/AddedLine'

const JANE = { id: 'u1', name: 'Jane Park' }
const SAM = { id: 'u2', name: 'Sam Lee' }
const ADDED = '2026-11-19T10:00:00Z'

describe('AddedLine', () => {
  it('shows who added the record, and nothing about changes until it changes', () => {
    render(<AddedLine record={{ created_at: ADDED, created_by: JANE, updated_at: ADDED, updated_by: JANE }} />)
    expect(screen.getByText(/^Added/)).toHaveTextContent(/^Added 2026-11-19 by Jane Park$/)
  })

  it('adds who changed it last, once it has changed', () => {
    render(
      <AddedLine
        record={{ created_at: ADDED, created_by: JANE, updated_at: '2026-12-01T09:00:00Z', updated_by: SAM }}
      />,
    )
    expect(screen.getByText(/^Added/)).toHaveTextContent(
      'Added 2026-11-19 by Jane Park · Changed 2026-12-01 by Sam Lee',
    )
  })

  it('counts a change by someone else in the same second', () => {
    render(<AddedLine record={{ created_at: ADDED, created_by: JANE, updated_at: ADDED, updated_by: SAM }} />)
    expect(screen.getByText(/^Added/)).toHaveTextContent(
      'Added 2026-11-19 by Jane Park · Changed 2026-11-19 by Sam Lee',
    )
  })

  it('shows "Sample data" for a record with no person', () => {
    render(<AddedLine record={{ created_at: ADDED, created_by: null, updated_at: ADDED, updated_by: null }} />)
    expect(screen.getByText(/^Added/)).toHaveTextContent('Added 2026-11-19 by Sample data')
  })
})
