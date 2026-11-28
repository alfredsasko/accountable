import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Dialog, { DialogActions } from '@/components/Dialog'

describe('Dialog', () => {
  it('shows its title, description and content', () => {
    render(
      <Dialog open onOpenChange={() => {}} title="Move deal" description="Pick the new stage.">
        <DialogActions>
          <button type="button">Move</button>
        </DialogActions>
      </Dialog>,
    )
    const dialog = screen.getByRole('dialog', { name: 'Move deal' })
    expect(dialog).toHaveAccessibleDescription('Pick the new stage.')
    expect(screen.getByRole('button', { name: 'Move' })).toBeInTheDocument()
  })

  it('has no description when none is given', () => {
    render(
      <Dialog open onOpenChange={() => {}} title="New deal">
        <p>Form</p>
      </Dialog>,
    )
    expect(screen.getByRole('dialog', { name: 'New deal' })).not.toHaveAttribute('aria-describedby')
  })

  it('closes with Escape or the Close button', async () => {
    const onOpenChange = vi.fn()
    render(
      <Dialog open onOpenChange={onOpenChange} title="New deal">
        <p>Form</p>
      </Dialog>,
    )
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    onOpenChange.mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it('shows nothing while closed', () => {
    render(
      <Dialog open={false} onOpenChange={() => {}} title="New deal">
        <p>Form</p>
      </Dialog>,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
