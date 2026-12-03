import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Route, Routes } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DealPage from '@/features/deals/DealPage'
import type { Deal } from '@/features/deals/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const DEAL: Deal = {
  id: 5,
  name: 'Acme renewal',
  organization: { id: 1, name: 'Acme' },
  main_contact: { id: 10, name: 'Jane Park' },
  stage: 'proposal',
  value: 12_500,
  probability: 60,
  close_date: '2026-11-14',
  position: 0,
  expected_revenue: 7_500,
  days_late: 5,
  set_by_hand: true,
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
}

const BARE: Deal = {
  ...DEAL,
  organization: null,
  main_contact: null,
  stage: 'new',
  probability: 10,
  close_date: null,
  expected_revenue: 1_250,
  days_late: null,
  set_by_hand: false,
}

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockClear()
})

/** A server holding one deal, which answers deletes with the given status. */
function server(deal: Deal | null, deleteStatus = 204) {
  return fakeFetch((method, path) => {
    if (method === 'DELETE') return { status: deleteStatus }
    if (path === '/deals/5') return deal ? { status: 200, body: deal } : { status: 404, body: { detail: 'Not found' } }
    if (path === '/deals/5/delete-preview') return { status: 200, body: { activities: 2, stage_changes: 1 } }
    if (path === '/meta')
      return { status: 200, body: { today: '2026-11-19', now: '2026-11-19T13:30:00Z', quarter_start: '2026-10-01' } }
    return { status: 200, body: [] }
  })
}

function openPage() {
  renderWithApp(
    <Routes>
      <Route path="deals/:id" element={<DealPage />} />
    </Routes>,
    { path: '/deals/5' },
  )
}

/** The value beside a label in the Details panel */
function fact(label: string) {
  const term = screen.getAllByRole('term').find((t) => t.textContent === label)!
  return term.nextElementSibling as HTMLElement
}

describe('DealPage', () => {
  it('shows a placeholder while the deal loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    openPage()
    expect(screen.getByRole('status', { name: 'Loading the deal' })).toBeInTheDocument()
  })

  it("says when the deal doesn't exist", async () => {
    server(null)
    openPage()
    expect(await screen.findByText(/This deal doesn't exist/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Back to Deals' })).toHaveAttribute('href', '/deals')
  })

  it("shows the deal's details, stage and timeline", async () => {
    server(DEAL)
    openPage()
    expect(await screen.findByRole('heading', { level: 1, name: 'Acme renewal' })).toBeInTheDocument()
    expect(screen.getByRole('banner')).toHaveTextContent('Late · 5 days')
    expect(
      within(screen.getByRole('list', { name: 'Stage' })).getByRole('button', { name: 'Proposal' }),
    ).toHaveAttribute('aria-current', 'step')
    expect(fact('Value')).toHaveTextContent('$12,500')
    expect(fact('Probability')).toHaveTextContent('60% Set by hand')
    expect(fact('Expected revenue')).toHaveTextContent('$7,500')
    expect(fact('Close date')).toHaveTextContent('2026-11-14')
    expect(within(fact('Organization')).getByRole('link', { name: 'Acme' })).toHaveAttribute('href', '/organizations/1')
    expect(within(fact('Main contact')).getByRole('link', { name: 'Jane Park' })).toHaveAttribute(
      'href',
      '/contacts/10',
    )
    expect(screen.getByRole('form', { name: 'Log activity' })).toBeInTheDocument()
    expect(await screen.findByText('No activity yet. Log the first one above.')).toBeInTheDocument()
  })

  it('says what a deal is missing', async () => {
    server(BARE)
    openPage()
    await screen.findByRole('heading', { level: 1, name: 'Acme renewal' })
    expect(screen.getByRole('banner')).not.toHaveTextContent('Late')
    expect(fact('Probability')).toHaveTextContent(/^10%$/)
    expect(fact('Close date')).toHaveTextContent('None')
    expect(fact('Organization')).toHaveTextContent('No organization')
    expect(fact('Main contact')).toHaveTextContent('None')
  })

  it('opens the deal for editing', async () => {
    server(DEAL)
    openPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit deal' })
    expect(within(dialog).getByRole('textbox', { name: 'Name' })).toHaveValue('Acme renewal')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('deletes the deal after asking, then goes back to Deals', async () => {
    const calls = server(DEAL)
    openPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete deal' })
    expect(await within(dialog).findByText(/Its 2 activities and 1 stage change will be deleted./)).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete deal' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent(/^\/deals$/))
    expect(calls).toContainEqual({ method: 'DELETE', path: '/deals/5', body: undefined })
    expect(toast).toHaveBeenCalledWith('Acme renewal deleted.')
  })

  it('stays on the deal when the delete fails', async () => {
    server(DEAL, 500)
    openPage()
    await userEvent.click(await screen.findByRole('button', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete deal' })
    await within(dialog).findByText(/This can't be undone./)
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete deal' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't delete. Try again."))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/5')
    expect(screen.getByRole('dialog', { name: 'Delete deal' })).toBeInTheDocument()
  })
})

describe('who added and changed the deal', () => {
  it('shows a line under the header', async () => {
    const alex = { id: 'u3', name: 'alex.morgan@example.com' }
    server({ ...DEAL, created_by: alex, updated_by: alex })
    openPage()
    expect(await screen.findByText(/^Added/)).toHaveTextContent(/^Added 2026-11-01 by alex.morgan@example.com$/)
  })
})
