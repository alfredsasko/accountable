import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WonCharts from '@/features/dashboard/WonCharts'
import type { Bucket, Dashboard } from '@/features/dashboard/types'

// jsdom lays nothing out, so every element reports a 600 x 230 box for the
// charts to draw into.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 600,
    bottom: 230,
    width: 600,
    height: 230,
    toJSON: () => ({}),
  })
})
afterEach(() => vi.restoreAllMocks())

function bucket(start: string, end: string, revenue: number | null, won: number | null): Bucket {
  return { start, end, label: start.slice(5), revenue_running: revenue, deals_won: won }
}

const BUCKETS = [
  bucket('2026-11-02', '2026-11-08', 10_000, 1),
  bucket('2026-11-09', '2026-11-15', 10_000, 0),
  bucket('2026-11-16', '2026-11-22', 30_000, 1),
  bucket('2026-11-23', '2026-11-29', null, null),
]

function data(extra: Partial<Dashboard> = {}): Dashboard {
  return {
    today: '2026-11-19',
    period: { key: 'qtd', start: '2026-10-01', end: '2026-12-31', axis_end: '2026-12-31', bucket: 'week' },
    won: { revenue: 30_000, deals_won: 2, deals_lost: 0, win_rate: 100 },
    buckets: BUCKETS,
    open: { value: 0, count: 0, expected_revenue: 0, late: 0 },
    funnel: [],
    follow_ups: { key: 'week', range_end: '2026-11-22', label: 'Due by Sunday', overdue: [], upcoming: [] },
    recent_activity: [],
    ...extra,
  }
}

/** Hovers the chart over the bucket at the given index, out of four across 600px. */
function hover(chart: HTMLElement, index: number) {
  const wrapper = chart.querySelector('.recharts-wrapper')!
  fireEvent.mouseMove(wrapper, { clientX: 56 + ((600 - 56 - 16) / 4) * (index + 0.5), clientY: 120 })
}

describe('WonCharts', () => {
  it('says so when no deals were won in the period', () => {
    render(<WonCharts data={data({ won: { revenue: 0, deals_won: 0, deals_lost: 3, win_rate: 0 }, buckets: [] })} />)
    expect(screen.getAllByText('No deals won in this period yet.')).toHaveLength(2)
    expect(screen.getByText('Running total, week by week')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
  })

  it('draws the running total and the deals won, week by week', () => {
    render(<WonCharts data={data()} />)
    expect(screen.getByRole('img', { name: 'Revenue won, running total by week' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Deals won each week' })).toBeInTheDocument()
    // The line ends at today's bucket with the running total above it.
    expect(screen.getByText('$30,000')).toBeInTheDocument()
    expect(screen.getAllByText('11-16').length).toBeGreaterThan(0)
  })

  it('labels the charts by month for a year', () => {
    const months = data({
      period: { key: 'ytd', start: '2026-01-01', end: '2026-12-31', axis_end: '2026-12-31', bucket: 'month' },
    })
    render(<WonCharts data={months} />)
    expect(screen.getByRole('img', { name: 'Revenue won, running total by month' })).toBeInTheDocument()
    expect(screen.getByText('Each month')).toBeInTheDocument()
  })

  it("shows a bucket's running total, up to today, on hover", async () => {
    render(<WonCharts data={data()} />)
    hover(screen.getByTestId('revenue-chart'), 2)
    expect(await screen.findByText('2026-11-16 to 2026-11-19')).toBeInTheDocument()
    expect(screen.getByText('2026-11-16 to 2026-11-19').parentElement).toHaveTextContent('Running total $30,000')
  })

  it("shows a bucket's deals won on hover", async () => {
    render(<WonCharts data={data()} />)
    hover(screen.getByTestId('deals-chart'), 0)
    expect(await screen.findByText('2026-11-02 to 2026-11-08')).toBeInTheDocument()
    expect(screen.getByText('2026-11-02 to 2026-11-08').parentElement).toHaveTextContent('Deals won 1')
  })

  it.each(['revenue-chart', 'deals-chart'])('says a future bucket is still to come on hover in %s', async (chart) => {
    render(<WonCharts data={data()} />)
    hover(screen.getByTestId(chart), 3)
    expect(await screen.findByText('Still to come')).toBeInTheDocument()
    expect(screen.getByText('From 2026-11-23')).toBeInTheDocument()
  })

  it('shows just the day for a bucket that starts today', async () => {
    render(<WonCharts data={data({ today: '2026-11-16' })} />)
    hover(screen.getByTestId('revenue-chart'), 2)
    expect(await screen.findByText('2026-11-16')).toBeInTheDocument()
  })
})
