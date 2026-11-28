import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DashboardPage from '@/features/dashboard/DashboardPage'
import type { Dashboard, FollowUpItem } from '@/features/dashboard/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

beforeEach(() => {
  // Only the date is faked, so the greeting is predictable and clicks still run.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-19T09:00:00'))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  toast.mockReset()
})

const META = { today: '2026-11-19', now: '2026-11-19T09:00:00Z', quarter_start: '2026-10-01', stages: [] }

function followUp(id: number, description: string, extra: Partial<FollowUpItem> = {}): FollowUpItem {
  return {
    id,
    type: 'call',
    description,
    follow_up_date: '2026-11-21',
    days_overdue: null,
    contact: null,
    deal: { id: 40, name: 'Acme renewal' },
    ...extra,
  }
}

const QTD: Dashboard = {
  today: '2026-11-19',
  period: { key: 'qtd', start: '2026-10-01', end: '2026-12-31', axis_end: '2026-12-31', bucket: 'week' },
  won: { revenue: 30_000, deals_won: 2, deals_lost: 1, win_rate: 67 },
  // The charts are covered in WonCharts.test.tsx.
  buckets: [],
  open: { value: 120_000, count: 1, expected_revenue: 45_000, late: 0 },
  funnel: [
    { stage: 'new', probability: 10, count: 1, value: 20_000, expected_revenue: 2_000 },
    { stage: 'proposal', probability: 50, count: 2, value: 100_000, expected_revenue: 50_000 },
  ],
  follow_ups: {
    key: 'week',
    range_end: '2026-11-22',
    label: 'Due by Sunday',
    overdue: [
      followUp(1, 'Send the contract', {
        follow_up_date: '2026-11-16',
        days_overdue: 3,
        deal: null,
        contact: { id: 9, name: 'Jane Park' },
      }),
    ],
    upcoming: [
      followUp(2, 'Call about pricing', { follow_up_date: '2026-11-19' }),
      followUp(3, 'Check in', { follow_up_date: '2026-11-21' }),
    ],
  },
  recent_activity: [
    {
      kind: 'stage_change',
      id: 5,
      at: '2026-11-18T16:00:00',
      type: null,
      description: null,
      follow_up_date: null,
      follow_up_done: null,
      from_stage: 'qualified',
      to_stage: 'proposal',
      deal: { id: 40, name: 'Acme renewal' },
      contact: null,
    },
    {
      kind: 'activity',
      id: 6,
      at: '2026-11-18T10:15:00',
      type: 'email',
      description: 'Sent the deck',
      follow_up_date: null,
      follow_up_done: null,
      from_stage: null,
      to_stage: null,
      deal: null,
      contact: { id: 9, name: 'Jane Park' },
    },
    {
      kind: 'activity',
      id: 7,
      at: '2026-11-17T10:15:00',
      type: 'note',
      description: 'A note on nothing',
      follow_up_date: null,
      follow_up_done: null,
      from_stage: null,
      to_stage: null,
      deal: null,
      contact: null,
    },
  ],
}

const LAST_YEAR: Dashboard = {
  ...QTD,
  period: { key: 'last_year', start: '2025-01-01', end: '2025-12-31', axis_end: '2025-12-31', bucket: 'month' },
  won: { revenue: 0, deals_won: 0, deals_lost: 0, win_rate: null },
  open: { ...QTD.open, count: 3, late: 2 },
}

const NOTHING_DUE: Dashboard = {
  ...QTD,
  follow_ups: { key: 'month', range_end: '2026-11-30', label: 'Due by month end', overdue: [], upcoming: [] },
  recent_activity: [],
}

function setup({ patchStatus = 200 } = {}) {
  const calls = fakeFetch((method, path) => {
    if (method === 'PATCH') return { status: patchStatus, body: {} }
    if (path === '/meta') return { status: 200, body: META }
    if (path.includes('period=last_year')) return { status: 200, body: LAST_YEAR }
    if (path.includes('follow_ups=month')) return { status: 200, body: NOTHING_DUE }
    return { status: 200, body: QTD }
  })
  renderWithApp(<DashboardPage />)
  return { calls }
}

const tile = (testId: string) => screen.getByTestId(testId)

describe('DashboardPage', () => {
  it('shows placeholders until the figures arrive', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    renderWithApp(<DashboardPage />)
    expect(screen.getByRole('status', { name: 'Loading the dashboard' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Won' })).not.toBeInTheDocument()
  })

  it("greets the user and shows this quarter's figures", async () => {
    setup()
    expect(await screen.findByRole('heading', { name: 'Good morning' })).toBeInTheDocument()
    expect(await screen.findByTestId('revenue-won')).toHaveTextContent('$30,000')
    expect(tile('revenue-won').parentElement).toHaveTextContent('2026-10-01 to today')
    expect(tile('deals-won')).toHaveTextContent('2')
    expect(tile('deals-won').parentElement).toHaveTextContent('1 lost in the same period')
    expect(tile('win-rate')).toHaveTextContent('67%')
    expect(screen.getByText('Of deals closed this quarter')).toBeInTheDocument()
    expect(tile('open-value')).toHaveTextContent('$120,000')
    expect(tile('open-value').parentElement).toHaveTextContent('1 open deal')
    expect(tile('open-expected')).toHaveTextContent('$45,000')
    expect(screen.getByText('No deals running late')).toBeInTheDocument()
  })

  it('switches to another period', async () => {
    const { calls } = setup()
    await screen.findByTestId('revenue-won')
    await userEvent.click(screen.getByRole('radio', { name: 'Last year' }))
    await waitFor(() => expect(tile('revenue-won')).toHaveTextContent('$0'))
    expect(calls.some((c) => c.path === '/dashboard?period=last_year&follow_ups=week')).toBe(true)
    expect(tile('revenue-won').parentElement).toHaveTextContent('2025-01-01 to 2025-12-31')
    expect(tile('win-rate')).toHaveTextContent('–')
    expect(screen.getByText('Of deals closed last year')).toBeInTheDocument()
    expect(screen.getByText('2 deals running late')).toBeInTheDocument()
    expect(tile('open-value').parentElement).toHaveTextContent('3 open deals')
  })

  it('shows the open pipeline by stage', async () => {
    setup()
    const funnel = await screen.findByRole('list', { name: 'Pipeline by stage' })
    const rows = within(funnel).getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('New')
    expect(rows[0]).toHaveTextContent('1 deal · usually 10%')
    expect(rows[0]).toHaveTextContent('$20,000')
    expect(rows[1]).toHaveTextContent('2 deals · usually 50%')
    expect(rows[1]).toHaveTextContent('Expected $50,000')
  })

  it('lists overdue follow-ups, then the ones due in the range', async () => {
    setup()
    const overdue = await screen.findByRole('region', { name: 'Overdue' })
    expect(within(overdue).getByRole('heading')).toHaveTextContent('Overdue · 1')
    expect(within(overdue).getByText('Send the contract')).toBeInTheDocument()
    expect(within(overdue).getByText('3 days')).toBeInTheDocument()
    expect(within(overdue).getByRole('link', { name: 'Jane Park' })).toHaveAttribute('href', '/contacts/9')

    const due = screen.getByRole('region', { name: 'Due by Sunday' })
    expect(within(due).getByRole('heading')).toHaveTextContent('Due by Sunday · 2')
    const [today, later] = within(due).getAllByRole('listitem')
    expect(today).toHaveTextContent('Call about pricing')
    expect(today).toHaveTextContent('Today')
    expect(later).toHaveTextContent('2026-11-21')
    expect(within(later).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute('href', '/deals/40')
  })

  it('switches the follow-up range and says when nothing is due', async () => {
    const { calls } = setup()
    await screen.findByRole('region', { name: 'Due by Sunday' })
    await userEvent.click(screen.getByRole('radio', { name: 'This month' }))
    expect(await screen.findByText('No follow-ups due by month end.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Overdue' })).not.toBeInTheDocument()
    expect(calls.some((c) => c.path === '/dashboard?period=qtd&follow_ups=month')).toBe(true)
    expect(screen.getByText('Nothing logged yet.')).toBeInTheDocument()
  })

  it('takes a follow-up off the list when it is ticked done', async () => {
    const { calls } = setup()
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mark done: Send the contract' }))
    expect(screen.queryByRole('region', { name: 'Overdue' })).not.toBeInTheDocument()
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({
        path: '/activities/1',
        body: { follow_up_done: true },
      }),
    )
  })

  it('puts a follow-up back when saving it fails', async () => {
    setup({ patchStatus: 500 })
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Mark done: Check in' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't save. Try again."))
    expect(screen.getByRole('checkbox', { name: 'Mark done: Check in' })).toBeInTheDocument()
  })

  it('shows recent activity with the record each one is on', async () => {
    setup()
    const recent = await screen.findByRole('list', { name: 'Recent activity' })
    const [move, email, note] = within(recent).getAllByRole('listitem')
    expect(move).toHaveTextContent('Moved from Qualified to Proposal')
    expect(within(move).getByRole('link', { name: 'Acme renewal' })).toHaveAttribute('href', '/deals/40')
    expect(email).toHaveTextContent('Sent the deck')
    expect(within(email).getByRole('link', { name: 'Jane Park' })).toHaveAttribute('href', '/contacts/9')
    expect(email).toHaveTextContent('2026-11-18 10:15')
    expect(within(note).queryByRole('link')).not.toBeInTheDocument()
  })
})
