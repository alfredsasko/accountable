import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import ConfirmDelete, { deleteMessage } from '@/components/ConfirmDelete'

describe('deleteMessage', () => {
  it('words an organization, plural and singular', () => {
    expect(deleteMessage('organization', 'Northwind Logistics', { contacts: 4, deals: 3 })).toBe(
      "Delete Northwind Logistics? Its 4 contacts and 3 deals will be kept, with no organization. This can't be undone.",
    )
    expect(deleteMessage('organization', 'Acme', { contacts: 1, deals: 1 })).toBe(
      "Delete Acme? Its 1 contact and 1 deal will be kept, with no organization. This can't be undone.",
    )
    expect(deleteMessage('organization', 'Acme', { contacts: 2, deals: 0 })).toBe(
      "Delete Acme? Its 2 contacts will be kept, with no organization. This can't be undone.",
    )
    expect(deleteMessage('organization', 'Acme', { contacts: 0, deals: 0 })).toBe("Delete Acme? This can't be undone.")
  })

  it('words a contact, plural and singular', () => {
    expect(deleteMessage('contact', 'Jane Park', { deals: 2, activities: 6 })).toBe(
      "Delete Jane Park? Their 2 deals will be kept, with no main contact. Their 6 activities will be deleted. This can't be undone.",
    )
    expect(deleteMessage('contact', 'Jane Park', { deals: 1, activities: 1 })).toBe(
      "Delete Jane Park? Their 1 deal will be kept, with no main contact. Their 1 activity will be deleted. This can't be undone.",
    )
    expect(deleteMessage('contact', 'Jane Park', { deals: 0, activities: 0 })).toBe(
      "Delete Jane Park? This can't be undone.",
    )
  })

  it('words a deal, plural and singular', () => {
    expect(deleteMessage('deal', 'Acme renewal', { activities: 5, stage_changes: 3 })).toBe(
      "Delete Acme renewal? Its 5 activities and 3 stage changes will be deleted. This can't be undone.",
    )
    expect(deleteMessage('deal', 'Acme renewal', { activities: 1, stage_changes: 1 })).toBe(
      "Delete Acme renewal? Its 1 activity and 1 stage change will be deleted. This can't be undone.",
    )
    expect(deleteMessage('deal', 'Acme renewal', { activities: 0, stage_changes: 2 })).toBe(
      "Delete Acme renewal? Its 2 stage changes will be deleted. This can't be undone.",
    )
  })
})

describe('ConfirmDelete', () => {
  it('shows the wording and a Delete button named for the record type', async () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDelete
        kind="deal"
        name="Acme renewal"
        counts={{ activities: 5, stage_changes: 3 }}
        open
        onOpenChange={() => {}}
        onConfirm={onConfirm}
      />,
    )
    expect(screen.getByRole('dialog')).toHaveTextContent('Its 5 activities and 3 stage changes will be deleted.')
    await userEvent.click(screen.getByRole('button', { name: 'Delete deal' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeInTheDocument()
  })

  it("can't confirm until the counts have loaded", () => {
    render(
      <ConfirmDelete
        kind="contact"
        name="Jane Park"
        counts={undefined}
        open
        onOpenChange={() => {}}
        onConfirm={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: 'Delete contact' })).toBeDisabled()
  })
})
