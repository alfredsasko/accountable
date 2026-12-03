import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OrganizationPage from '@/features/organizations/OrganizationPage'
import type { Deal } from '@/features/deals/types'
import type { OrganizationDetail } from '@/features/organizations/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const DEAL: Deal = {
  id: 0,
  name: '',
  organization: { id: 7, name: 'Northwind Logistics' },
  main_contact: null,
  stage: 'new',
  value: 0,
  probability: 10,
  close_date: null,
  position: 0,
  expected_revenue: 0,
  days_late: null,
  set_by_hand: false,
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
}

const NORTHWIND: OrganizationDetail = {
  id: 7,
  name: 'Northwind Logistics',
  website: 'https://northwind.example',
  industry: 'Logistics',
  notes: 'Met at the trade show.',
  contact_count: 2,
  open_deal_count: 1,
  open_value: 20_000,
  won_value: 30_000,
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
  contacts: [
    { id: 10, name: 'Jane Park', status: 'customer', job_title: 'COO', email: 'jane@northwind.example' },
    { id: 11, name: 'Sam Lee', status: 'lead', job_title: null, email: null },
  ],
  deals: [
    { ...DEAL, id: 1, name: 'Fleet tracking', stage: 'negotiation', value: 20_000, close_date: '2026-12-15' },
    { ...DEAL, id: 2, name: 'Warehouse pilot', stage: 'won', value: 30_000, close_date: '2026-09-30' },
  ],
}

const EMPTY: OrganizationDetail = {
  ...NORTHWIND,
  website: null,
  industry: null,
  notes: null,
  contact_count: 0,
  open_deal_count: 0,
  open_value: 0,
  won_value: 0,
  contacts: [],
  deals: [],
}

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockClear()
})

function server(organization: OrganizationDetail | null, deleteStatus = 204) {
  return fakeFetch((method, path) => {
    if (method === 'DELETE') return { status: deleteStatus }
    if (path === '/organizations/7')
      return organization ? { status: 200, body: organization } : { status: 404, body: { detail: 'Not found' } }
    if (path === '/organizations/7/delete-preview') return { status: 200, body: { contacts: 2, deals: 2 } }
    return { status: 200, body: [] }
  })
}

function openPage() {
  renderWithApp(
    <Routes>
      <Route path="organizations/:id" element={<OrganizationPage />} />
    </Routes>,
    { path: '/organizations/7' },
  )
}

/** A panel, found by its heading */
const panel = (title: string) => screen.getByRole('heading', { name: title }).closest('section')!

describe('OrganizationPage', () => {
  it('shows a placeholder while the organization loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    openPage()
    expect(screen.getByRole('status', { name: 'Loading the organization' })).toBeInTheDocument()
  })

  it("says when the organization doesn't exist", async () => {
    server(null)
    openPage()
    expect(await screen.findByText(/This organization doesn't exist/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Organizations' })).toHaveAttribute('href', '/organizations')
  })

  it('shows the details, notes and totals', async () => {
    server(NORTHWIND)
    openPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Northwind Logistics' })).toBeInTheDocument()
    const header = within(screen.getByRole('banner'))
    expect(header.getByText('Logistics')).toBeInTheDocument()
    expect(header.getByRole('link', { name: 'northwind.example' })).toHaveAttribute('href', 'https://northwind.example')
    expect(header.getByText('Met at the trade show.')).toBeInTheDocument()
    expect(screen.getByText('Open pipeline').parentElement).toHaveTextContent('$20,000' + '1 open deal')
    expect(screen.getByText('Value won to date').parentElement).toHaveTextContent('$30,000' + '1 deal won')
  })

  it('lists its contacts and deals', async () => {
    server(NORTHWIND)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Northwind Logistics' })

    const contacts = within(panel('Contacts'))
    expect(contacts.getByText('2 contacts')).toBeInTheDocument()
    const jane = contacts.getByRole('link', { name: 'Jane Park' })
    expect(jane).toHaveAttribute('href', '/contacts/10')
    expect(jane.closest('li')).toHaveTextContent('COO · jane@northwind.example')
    expect(jane.closest('li')).toHaveTextContent('Customer')
    expect(contacts.getByRole('link', { name: 'Sam Lee' }).closest('li')).toHaveTextContent('Lead')

    const deals = within(panel('Deals'))
    expect(deals.getByText('2 deals')).toBeInTheDocument()
    const fleet = deals.getByRole('link', { name: 'Fleet tracking' })
    expect(fleet).toHaveAttribute('href', '/deals/1')
    expect(fleet.closest('li')).toHaveTextContent('Negotiation$20,0002026-12-15')
  })

  it('says when it has no contacts or deals yet', async () => {
    server(EMPTY)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Northwind Logistics' })
    expect(within(panel('Contacts')).getByText('No contacts yet.')).toBeInTheDocument()
    expect(within(panel('Deals')).getByText('No deals yet.')).toBeInTheDocument()
    expect(screen.getByText('Value won to date').parentElement).toHaveTextContent('0 deals won')
    expect(within(screen.getByRole('banner')).queryByRole('link')).not.toBeInTheDocument()
  })

  it('opens the organization for editing', async () => {
    server(NORTHWIND)
    openPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('Northwind Logistics')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deletes the organization after asking, then goes back to Organizations', async () => {
    const calls = server(NORTHWIND)
    openPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete organization' })
    expect(await within(dialog).findByText(/Its 2 contacts and 2 deals will be kept/)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete organization' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/organizations$/))
    expect(calls).toContainEqual({ method: 'DELETE', path: '/organizations/7', body: undefined })
    expect(toast).toHaveBeenCalledWith('Northwind Logistics deleted.')
  })

  it('stays on the organization when the delete fails', async () => {
    server(NORTHWIND, 500)
    openPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete organization' })
    await within(dialog).findByText(/This can't be undone./)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete organization' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't delete. Try again."))
    expect(screen.getByTestId('location')).toHaveTextContent('/organizations/7')
  })
})

describe('who added and changed the organization', () => {
  it('shows a line under the header', async () => {
    server({
      ...NORTHWIND,
      created_by: { id: 'u1', name: 'Jane Park' },
      updated_at: '2026-12-01T10:00:00Z',
      updated_by: { id: 'u2', name: 'Sam Lee' },
    })
    openPage()
    expect(await screen.findByText(/^Added/)).toHaveTextContent(
      'Added 2026-11-01 by Jane Park · Changed 2026-12-01 by Sam Lee',
    )
  })
})
