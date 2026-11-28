import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RecordHeader, { Detail } from '@/components/RecordHeader'

describe('RecordHeader', () => {
  it('shows the name, badges, details and notes', () => {
    render(
      <RecordHeader
        title="Acme"
        badges={<span>Won</span>}
        details={<Detail>Manufacturing</Detail>}
        notes="Met at the trade show."
        onEdit={() => {}}
        onDelete={() => {}}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Acme' })).toBeInTheDocument()
    expect(screen.getByText('Won')).toBeInTheDocument()
    expect(screen.getByText('Manufacturing')).toBeInTheDocument()
    expect(screen.getByText('Met at the trade show.')).toBeInTheDocument()
  })

  it('leaves out notes when there are none', () => {
    render(<RecordHeader title="Acme" notes={null} onEdit={() => {}} onDelete={() => {}} />)
    expect(screen.getByRole('banner')).toHaveTextContent(/^AcmeEditDelete$/)
  })

  it('has Edit and Delete', async () => {
    const onEdit = vi.fn()
    const onDelete = vi.fn()
    render(<RecordHeader title="Acme" onEdit={onEdit} onDelete={onDelete} />)
    await userEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(onEdit).toHaveBeenCalledOnce()
    expect(onDelete).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(onDelete).toHaveBeenCalledOnce()
  })
})
