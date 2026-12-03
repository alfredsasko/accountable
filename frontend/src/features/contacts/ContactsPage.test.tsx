import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ContactsPage from '@/features/contacts/ContactsPage'
import type { Contact } from '@/features/contacts/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockReset()
})

function contact(id: number, name: string, extra: Partial<Contact> = {}): Contact {
  return {
    id,
    name,
    email: null,
    phone: null,
    job_title: null,
    organization: null,
    status: 'lead',
    created_at: '2026-11-01T10:00:00Z',
    created_by: null,
    updated_at: '2026-11-01T10:00:00Z',
    updated_by: null,
    ...extra,
  }
}

const CONTACTS = [
  contact(1, 'Jane Park', {
    status: 'customer',
    organization: { id: 7, name: 'Acme' },
    email: 'jane@acme.example',
    phone: '555-0100',
    job_title: 'Buyer',
  }),
  contact(2, 'Ben Ode', { status: 'qualified' }),
  contact(3, 'Ada Lane'),
]

function setup({ deleteStatus = 204, path = '/contacts' } = {}) {
  const calls = fakeFetch((method, p) => {
    if (method === 'DELETE') return { status: deleteStatus }
    if (p.endsWith('/delete-preview')) return { status: 200, body: { deals: 2, activities: 1 } }
    if (p === '/contacts') return { status: 200, body: CONTACTS }
    return { status: 200, body: [] }
  })
  const view = renderWithApp(<ContactsPage />, { path, data: { '["contacts"]': CONTACTS, '["organizations"]': [] } })
  return { calls, ...view }
}

const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((row) => within(row).getAllByRole('cell')[0].textContent)

describe('ContactsPage', () => {
  it('lists the contacts by name with their status and details', () => {
    setup()
    expect(screen.getByRole('heading', { name: 'Contacts' })).toBeInTheDocument()
    expect(names()).toEqual(['Ada Lane', 'Ben Ode', 'Jane Park'])
    const jane = screen.getByRole('row', { name: /Jane Park/ })
    expect(within(jane).getByText('Customer')).toBeInTheDocument()
    expect(within(jane).getByText('Acme')).toBeInTheDocument()
    expect(within(jane).getByText('555-0100')).toBeInTheDocument()
  })

  it('counts each status and filters by it', async () => {
    setup()
    const statuses = screen.getByRole('radiogroup', { name: 'Status' })
    expect(within(statuses).getByRole('radio', { name: 'All 3' })).toBeChecked()
    await userEvent.click(within(statuses).getByRole('radio', { name: 'Customer 1' }))
    expect(names()).toEqual(['Jane Park'])
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts?status=customer')
    await userEvent.click(within(statuses).getByRole('radio', { name: 'All 3' }))
    expect(names()).toHaveLength(3)
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/contacts$/)
  })

  it('starts filtered when the address has a status', () => {
    setup({ path: '/contacts?status=qualified' })
    expect(names()).toEqual(['Ben Ode'])
    expect(screen.getByRole('radio', { name: 'Qualified 1' })).toBeChecked()
  })

  it('opens the new contact form', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'New contact' }))
    expect(screen.getByRole('dialog', { name: 'New contact' })).toBeInTheDocument()
  })

  it('opens the edit form filled in with the contact', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Jane Park' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Jane Park')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('says what a delete keeps and removes, then deletes', async () => {
    const { calls } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Delete Jane Park' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete contact' })
    expect(
      await within(dialog).findByText(
        "Delete Jane Park? Their 2 deals will be kept, with no main contact. Their 1 activity will be deleted. This can't be undone.",
      ),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete contact' }))
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/contacts/1')).toBe(true))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(toast).toHaveBeenCalledWith('Jane Park deleted.')
  })

  it('keeps the dialog open and says so when a delete fails', async () => {
    setup({ deleteStatus: 500 })
    await userEvent.click(screen.getByRole('button', { name: 'Delete Ada Lane' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete contact' })
    await within(dialog).findByText(/Delete Ada Lane\?/)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete contact' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't delete. Try again."))
    expect(screen.getByRole('dialog', { name: 'Delete contact' })).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
