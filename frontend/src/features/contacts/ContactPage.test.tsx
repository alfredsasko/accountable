import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ContactPage from '@/features/contacts/ContactPage'
import type { ContactDetail } from '@/features/contacts/types'
import type { Deal } from '@/features/deals/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockReset()
})

const DEAL: Deal = {
  id: 40,
  name: 'Acme renewal',
  organization: { id: 7, name: 'Acme' },
  main_contact: { id: 1, name: 'Jane Park' },
  stage: 'proposal',
  value: 12_500,
  probability: 50,
  close_date: '2026-12-01',
  position: 0,
  expected_revenue: 6_250,
  days_late: null,
  set_by_hand: false,
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
}

const JANE: ContactDetail = {
  id: 1,
  name: 'Jane Park',
  email: 'jane@acme.example',
  phone: '555-0100',
  job_title: 'Buyer',
  organization: { id: 7, name: 'Acme' },
  status: 'customer',
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
  deals: [DEAL],
}

const BARE: ContactDetail = {
  ...JANE,
  email: null,
  phone: null,
  job_title: null,
  organization: null,
  status: 'lead',
  deals: [],
}

const TIMELINE = [
  {
    kind: 'activity',
    id: 3,
    at: '2026-11-18T09:30:00',
    type: 'call',
    description: 'Talked pricing',
    follow_up_date: null,
    follow_up_done: null,
    from_stage: null,
    to_stage: null,
    deal: { id: 40, name: 'Acme renewal' },
    contact: { id: 1, name: 'Jane Park' },
  },
]

function setup(contact: ContactDetail | 'missing', timeline: unknown = TIMELINE) {
  const calls = fakeFetch((method, path) => {
    if (method === 'DELETE') return { status: 204 }
    if (method === 'PATCH') return { status: 200, body: contact }
    if (path === '/contacts/1') {
      return contact === 'missing' ? { status: 404, body: { detail: 'Not found' } } : { status: 200, body: contact }
    }
    if (path === '/contacts/1/timeline') return { status: 200, body: timeline }
    if (path === '/contacts/1/delete-preview') return { status: 200, body: { deals: 1, activities: 1 } }
    return { status: 200, body: [] }
  })
  showContactOne()
  return { calls }
}

// The page reads the contact's id from the address.
function showContactOne() {
  renderWithApp(
    <Routes>
      <Route path="/contacts/:id" element={<ContactPage />} />
      <Route path="*" element={null} />
    </Routes>,
    { path: '/contacts/1' },
  )
}

describe('ContactPage', () => {
  it('shows a placeholder while the contact loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    showContactOne()
    expect(screen.getByRole('status', { name: 'Loading the contact' })).toBeInTheDocument()
  })

  it("says so when the contact doesn't exist", async () => {
    setup('missing')
    expect(await screen.findByText(/This contact doesn't exist/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Contacts' })).toHaveAttribute('href', '/contacts')
  })

  it('shows the contact, their deals and their timeline', async () => {
    setup(JANE)
    expect(await screen.findByRole('heading', { name: 'Jane Park' })).toBeInTheDocument()
    expect(screen.getByText('Customer')).toBeInTheDocument()
    expect(screen.getByText('Buyer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/organizations/7')
    expect(screen.getByRole('link', { name: 'jane@acme.example' })).toHaveAttribute('href', 'mailto:jane@acme.example')
    expect(screen.getByText('555-0100')).toBeInTheDocument()

    const deals = screen.getByRole('heading', { name: 'Deals' }).closest('section')!
    expect(within(deals).getByText('Main contact on 1')).toBeInTheDocument()
    expect(within(deals).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute('href', '/deals/40')
    expect(within(deals).getByText('Proposal')).toBeInTheDocument()
    expect(within(deals).getByText('$12,500')).toBeInTheDocument()

    const timeline = await screen.findByRole('list', { name: 'Timeline' })
    expect(within(timeline).getByText('Talked pricing')).toBeInTheDocument()
    // On a contact's page, each entry says which deal it was on.
    expect(within(timeline).getByRole('link', { name: 'Acme renewal' })).toBeInTheDocument()
  })

  it('shows a contact with no organization, details or deals', async () => {
    setup(BARE, [])
    expect(await screen.findByRole('heading', { name: 'Jane Park' })).toBeInTheDocument()
    expect(screen.getByText('No organization')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /@/ })).not.toBeInTheDocument()
    expect(screen.getByText('Not the main contact on any deal.')).toBeInTheDocument()
    expect(await screen.findByText('No activity yet. Log the first one above.')).toBeInTheDocument()
  })

  it('saves an edit to the contact', async () => {
    const { calls } = setup(JANE)
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = screen.getByRole('dialog', { name: 'Edit contact' })
    const email = within(dialog).getByRole('textbox', { name: 'Email' })
    expect(email).toHaveValue('jane@acme.example')
    await userEvent.clear(email)
    await userEvent.type(email, 'jane.park@acme.example')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({
      path: '/contacts/1',
      body: { email: 'jane.park@acme.example', organization_id: 7, status: 'customer' },
    })
  })

  it('goes back to Contacts after a delete', async () => {
    const { calls } = setup(JANE)
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete contact' })
    await within(dialog).findByText(/Their 1 deal will be kept/)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete contact' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/contacts'))
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/contacts/1')).toBe(true)
    expect(toast).toHaveBeenCalledWith('Jane Park deleted.')
  })
})

describe('who added and changed the contact', () => {
  it('shows "Sample data" under the header of a sample contact', async () => {
    setup(JANE)
    expect(await screen.findByText(/^Added/)).toHaveTextContent(/^Added 2026-11-01 by Sample data$/)
  })
})
