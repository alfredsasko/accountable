import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import OrganizationsPage from '@/features/organizations/OrganizationsPage'
import type { Organization } from '@/features/organizations/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const BASE: Organization = {
  id: 0,
  name: '',
  website: null,
  industry: null,
  notes: null,
  contact_count: 0,
  open_deal_count: 0,
  open_value: 0,
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
}

const ORGANIZATIONS: Organization[] = [
  {
    ...BASE,
    id: 1,
    name: 'Northwind Logistics',
    website: 'https://northwind.example/',
    industry: 'Logistics',
    contact_count: 4,
    open_deal_count: 2,
    open_value: 45_000,
  },
  { ...BASE, id: 2, name: 'Acme', website: 'acme.example', industry: 'Manufacturing', contact_count: 12 },
  { ...BASE, id: 3, name: 'Globex' },
]

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockClear()
})

function setup() {
  const calls = fakeFetch((method, path) => {
    if (method === 'DELETE') return { status: 204 }
    if (path === '/organizations') return { status: 200, body: ORGANIZATIONS }
    if (path === '/organizations/1/delete-preview') return { status: 200, body: { contacts: 4, deals: 3 } }
    return { status: 200, body: [] }
  })
  renderWithApp(<OrganizationsPage />, { path: '/organizations' })
  return calls
}

const bodyRows = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')
const names = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)
const row = (name: string) => screen.getByRole('link', { name }).closest('tr')!

describe('OrganizationsPage', () => {
  it('lists the organizations by name', async () => {
    setup()
    expect(await screen.findByText('3 organizations')).toBeInTheDocument()
    expect(names()).toEqual(['Acme', 'Globex', 'Northwind Logistics'])
  })

  it("shows each organization's industry, website and figures", async () => {
    setup()
    await screen.findByText('3 organizations')
    const northwind = within(row('Northwind Logistics'))
    expect(northwind.getByText('Logistics')).toBeInTheDocument()
    expect(northwind.getByRole('link', { name: 'northwind.example' })).toHaveAttribute(
      'href',
      'https://northwind.example/',
    )
    expect(northwind.getByText('$45,000')).toBeInTheDocument()
    expect(within(row('Acme')).getByRole('link', { name: 'acme.example' })).toHaveAttribute(
      'href',
      'https://acme.example',
    )
    expect(within(row('Globex')).getAllByRole('link')).toHaveLength(1)
  })

  it('sorts by contact count', async () => {
    setup()
    await screen.findByText('3 organizations')
    await userEvent.click(within(screen.getByRole('columnheader', { name: 'Contacts' })).getByRole('button'))
    expect(names()).toEqual(['Globex', 'Northwind Logistics', 'Acme'])
  })

  it('opens a new organization', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'New organization' }))
    expect(await screen.findByRole('dialog', { name: 'New organization' })).toBeInTheDocument()
  })

  it('opens an organization for editing, and closes it', async () => {
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Acme' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit organization' })
    expect(within(dialog).getByRole('textbox', { name: /Name/ })).toHaveValue('Acme')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('deletes an organization after asking', async () => {
    const calls = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Northwind Logistics' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete organization' })
    expect(
      await within(dialog).findByText(/Its 4 contacts and 3 deals will be kept, with no organization./),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete organization' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Northwind Logistics deleted.'))
    expect(calls).toContainEqual({ method: 'DELETE', path: '/organizations/1', body: undefined })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the delete question on Cancel', async () => {
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Acme' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete organization' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })
})
