import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DealsPage from '@/features/deals/DealsPage'
import type { Deal } from '@/features/deals/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const BASE: Deal = {
  id: 0,
  name: '',
  organization: null,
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

const DEALS: Deal[] = [
  {
    ...BASE,
    id: 1,
    name: 'Acme renewal',
    organization: { id: 1, name: 'Acme' },
    main_contact: { id: 10, name: 'Jane Park' },
    stage: 'proposal',
    value: 12_500,
    probability: 60,
    close_date: '2026-11-14',
    expected_revenue: 7_500,
    days_late: 5,
    set_by_hand: true,
  },
  { ...BASE, id: 2, name: 'Globex pilot', value: 5_000, expected_revenue: 500 },
  {
    ...BASE,
    id: 3,
    name: 'Initech expansion',
    organization: { id: 3, name: 'Initech' },
    stage: 'won',
    value: 30_000,
    probability: 100,
    close_date: '2026-10-01',
    expected_revenue: 30_000,
  },
]

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockClear()
})

function setup() {
  const calls = fakeFetch((method, path) => {
    if (method === 'DELETE') return { status: 204 }
    if (path === '/deals') return { status: 200, body: DEALS }
    if (path === '/deals/1/delete-preview') return { status: 200, body: { activities: 3, stage_changes: 2 } }
    if (path === '/meta')
      return { status: 200, body: { today: '2026-11-19', now: '2026-11-19T13:30:00Z', quarter_start: '2026-10-01' } }
    return { status: 200, body: [] }
  })
  renderWithApp(<DealsPage />, { path: '/deals' })
  return calls
}

const bodyRows = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')
const names = () => bodyRows().map((row) => within(row).getAllByRole('cell')[0].textContent)
const row = (name: string) => screen.getByRole('link', { name }).closest('tr')!
const sortBy = (header: string) =>
  userEvent.click(within(screen.getByRole('columnheader', { name: header })).getByRole('button'))

describe('DealsPage', () => {
  it('lists the deals, soonest close date first and undated last', async () => {
    setup()
    expect(await screen.findByText('3 deals')).toBeInTheDocument()
    expect(names()).toEqual(['Initech expansion', 'Acme renewal', 'Globex pilot'])
  })

  it("shows each deal's figures, stage and lateness", async () => {
    setup()
    await screen.findByText('3 deals')
    const acme = within(row('Acme renewal'))
    expect(acme.getByText('Acme')).toBeInTheDocument()
    expect(acme.getByText('Jane Park')).toBeInTheDocument()
    expect(acme.getByText('Proposal')).toBeInTheDocument()
    expect(acme.getByText('$12,500')).toBeInTheDocument()
    expect(acme.getByLabelText('Set by hand')).toBeInTheDocument()
    expect(acme.getByText('$7,500')).toBeInTheDocument()
    expect(acme.getByText('Late · 5 days')).toBeInTheDocument()

    const globex = within(row('Globex pilot'))
    expect(globex.getByText('No organization')).toBeInTheDocument()
    expect(globex.getByText('10%')).toBeInTheDocument()
    expect(globex.queryByLabelText('Set by hand')).not.toBeInTheDocument()
    expect(globex.queryByText(/Late/)).not.toBeInTheDocument()
  })

  it('sorts stages in pipeline order, and deals with no organization last', async () => {
    setup()
    await screen.findByText('3 deals')
    await sortBy('Stage')
    expect(names()).toEqual(['Globex pilot', 'Acme renewal', 'Initech expansion'])
    await sortBy('Organization')
    expect(names()).toEqual(['Acme renewal', 'Initech expansion', 'Globex pilot'])
  })

  it('opens a new deal', async () => {
    setup()
    await userEvent.click(screen.getByRole('button', { name: 'New deal' }))
    expect(await screen.findByRole('dialog', { name: 'New deal' })).toBeInTheDocument()
  })

  it('opens a deal for editing, and closes it', async () => {
    setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Globex pilot' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Globex pilot')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('deletes a deal after asking', async () => {
    const calls = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Acme renewal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete deal' })
    expect(await within(dialog).findByText(/Its 3 activities and 2 stage changes will be deleted./)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete deal' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Acme renewal deleted.'))
    expect(calls).toContainEqual({ method: 'DELETE', path: '/deals/1', body: undefined })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('closes the delete question on Cancel', async () => {
    const calls = setup()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Acme renewal' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete deal' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
  })
})
