import type { Page } from '@playwright/test'
import { expect, getJson, test } from './fixtures'

type Ref = { id: number; name: string }
type Deal = {
  id: number
  name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
  days_late: number | null
  main_contact: Ref | null
}
type Dash = {
  follow_ups: {
    label: string
    overdue: { description: string }[]
    upcoming: { description: string; follow_up_date: string }[]
  }
}

const TODAY = '2026-11-19'
const money = (n: number) => `$${n.toLocaleString('en-US')}`
const OPEN = ['new', 'qualified', 'proposal', 'negotiation']
const NAMES: Record<string, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
}

const PERIODS = [
  { key: 'qtd', label: 'Quarter to date', start: '2026-10-01', end: TODAY, axisEnd: '2026-12-31', bucket: 'week' },
  { key: 'ytd', label: 'Year to date', start: '2026-01-01', end: TODAY, axisEnd: '2026-12-31', bucket: 'month' },
  {
    key: 'last_quarter',
    label: 'Last quarter',
    start: '2026-07-01',
    end: '2026-09-30',
    axisEnd: '2026-09-30',
    bucket: 'week',
  },
  {
    key: 'last_year',
    label: 'Last year',
    start: '2025-01-01',
    end: '2025-12-31',
    axisEnd: '2025-12-31',
    bucket: 'month',
  },
] as const

const iso = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (day: string, n: number) => iso(new Date(Date.parse(day) + n * 86_400_000))

/** The buckets' first days, worked out here rather than read from the API. */
function bucketStarts(start: string, axisEnd: string, kind: 'week' | 'month'): string[] {
  const starts: string[] = []
  let day = start
  while (day <= axisEnd) {
    starts.push(day)
    if (kind === 'week') {
      const weekday = (new Date(Date.parse(day)).getUTCDay() + 6) % 7 // Monday is 0
      day = addDays(day, 7 - weekday)
    } else {
      const d = new Date(Date.parse(day))
      day = iso(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1)))
    }
  }
  return starts
}

const section = (page: Page, name: string) => page.getByRole('region', { name })

test('the won figures match the deals for each period, with a point or bar for each bucket up to today', async ({
  page,
  api,
}) => {
  const deals = await getJson<Deal[]>(api, 'deals')
  await page.goto('/')
  for (const period of PERIODS) {
    await page.getByRole('radiogroup', { name: 'Period' }).getByRole('radio', { name: period.label }).click()
    const inPeriod = (d: Deal) => d.close_date !== null && d.close_date >= period.start && d.close_date <= period.end
    const won = deals.filter((d) => d.stage === 'won' && inPeriod(d))
    const lost = deals.filter((d) => d.stage === 'lost' && inPeriod(d))
    const closed = won.length + lost.length
    const rate = closed ? `${Math.floor((200 * won.length + closed) / (2 * closed))}%` : '–'

    await expect(page.getByTestId('revenue-won'), period.key).toHaveText(money(won.reduce((s, d) => s + d.value, 0)))
    await expect(page.getByTestId('deals-won'), period.key).toHaveText(String(won.length))
    await expect(page.getByText(`${lost.length} lost in the same period`), period.key).toBeVisible()
    await expect(page.getByTestId('win-rate'), period.key).toHaveText(rate)

    // One axis label per bucket, running to the end of the period
    const starts = bucketStarts(period.start, period.axisEnd, period.bucket)
    const labels = starts.map((s) => (period.bucket === 'week' ? s.slice(5) : s.slice(0, 7)))
    const ticks = page
      .getByTestId('deals-chart')
      .locator('.recharts-xAxis-tick-labels .recharts-cartesian-axis-tick-value')
    await expect(ticks, period.key).toHaveText(labels)
    // A bar for each bucket up to today that has a win
    const upToToday = starts.filter((s) => s <= TODAY)
    const ends = [...starts.slice(1).map((s) => addDays(s, -1)), period.axisEnd]
    const withWins = upToToday.filter((s, i) => won.some((d) => d.close_date! >= s && d.close_date! <= ends[i])).length
    await expect(
      page.getByTestId('deals-chart').locator('.recharts-bar-rectangle path.recharts-rectangle'),
      period.key,
    ).toHaveCount(withWins)
    // The line ends at today, labeled with the running total
    await expect(page.getByTestId('revenue-chart'), period.key).toContainText(
      money(won.reduce((s, d) => s + d.value, 0)),
    )
  }
})

test('the open figures and the funnel match the open deals', async ({ page, api }) => {
  const deals = (await getJson<Deal[]>(api, 'deals')).filter((d) => OPEN.includes(d.stage))
  const expected = (list: Deal[]) => Math.floor((list.reduce((s, d) => s + d.value * d.probability, 0) + 50) / 100)
  await page.goto('/')
  await expect(page.getByTestId('open-value')).toHaveText(money(deals.reduce((s, d) => s + d.value, 0)))
  await expect(page.getByTestId('open-expected')).toHaveText(money(expected(deals)))
  await expect(page.getByText(`${deals.length} open deals`)).toBeVisible()
  const late = deals.filter((d) => d.days_late !== null).length
  await expect(page.getByText(`${late} deals running late`)).toBeVisible()

  const funnel = page.getByRole('list', { name: 'Pipeline by stage' })
  for (const stage of OPEN) {
    const inStage = deals.filter((d) => d.stage === stage)
    const row = funnel.locator(`[data-stage="${stage}"]`)
    await expect(row).toContainText(NAMES[stage])
    await expect(row).toContainText(`${inStage.length} deal${inStage.length === 1 ? '' : 's'}`)
    await expect(row).toContainText(money(inStage.reduce((s, d) => s + d.value, 0)))
    await expect(row).toContainText(`Expected ${money(expected(inStage))}`)
  }
})

test('the follow-up picker changes the heading and the list', async ({ page, api }) => {
  await page.goto('/')
  const picker = page.getByRole('radiogroup', { name: 'Follow-ups due by' })
  for (const [label, key, heading] of [
    ['This month', 'month', 'Due by month end'],
    ['This quarter', 'quarter', 'Due by quarter end'],
    ['This week', 'week', 'Due by Sunday'],
  ] as const) {
    await picker.getByRole('radio', { name: label }).click()
    const data = await getJson<Dash>(api, `dashboard?follow_ups=${key}`)
    expect(data.follow_ups.label).toBe(heading)
    const group = section(page, heading)
    await expect(group.getByRole('heading')).toHaveText(`${heading} · ${data.follow_ups.upcoming.length}`)
    await expect(group.getByRole('listitem')).toHaveCount(data.follow_ups.upcoming.length)
    for (const item of data.follow_ups.upcoming) await expect(group).toContainText(item.description)
    await expect(section(page, 'Overdue').getByRole('listitem')).toHaveCount(data.follow_ups.overdue.length)
  }
})

test('the follow-up due today shows "Today"', async ({ page, api }) => {
  const data = await getJson<Dash>(api, 'dashboard')
  const due = data.follow_ups.upcoming.filter((i) => i.follow_up_date === TODAY)
  expect(due.length).toBeGreaterThan(0)
  await page.goto('/')
  const row = section(page, 'Due by Sunday').getByRole('listitem').filter({ hasText: due[0].description })
  await expect(row).toContainText('Today')
  await expect(row).not.toContainText(TODAY)
})

test('marking a deal won on its page changes the dashboard and makes the contact a customer', async ({ page, api }) => {
  const contacts = await getJson<{ id: number; status: string }[]>(api, 'contacts')
  const leads = new Set(contacts.filter((c) => c.status !== 'customer').map((c) => c.id))
  const deal = (await getJson<Deal[]>(api, 'deals')).find(
    (d) => OPEN.includes(d.stage) && d.main_contact && leads.has(d.main_contact.id),
  )!
  await page.goto('/')
  const revenue = Number((await page.getByTestId('revenue-won').innerText()).replace(/[$,]/g, ''))
  const won = Number(await page.getByTestId('deals-won').innerText())

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Mark won' }).click()
  await expect(page.locator('[data-sonner-toast]')).toContainText(
    `${deal.name} won. Close date set to ${TODAY}. ${deal.main_contact!.name} is now a customer.`,
  )
  await expect(page.getByTestId('deal-close-date')).toHaveText(TODAY)

  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByTestId('revenue-won')).toHaveText(money(revenue + deal.value))
  await expect(page.getByTestId('deals-won')).toHaveText(String(won + 1))
  await expect(page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem').first()).toContainText(
    `Moved from ${NAMES[deal.stage]} to Won`,
  )
  await page.goto(`/contacts/${deal.main_contact!.id}`)
  await expect(page.getByText('Customer', { exact: true }).first()).toBeVisible()
})

test('a follow-up logged for this week appears on the dashboard', async ({ page, api }) => {
  const contacts = await getJson<Ref[]>(api, 'contacts')
  await page.goto(`/contacts/${contacts[0].id}`)
  const box = page.getByRole('form', { name: 'Log activity' })
  await box.getByRole('textbox', { name: 'Description' }).fill('Send the onboarding checklist')
  await box.getByLabel('Follow-up date').fill('2026-11-21')
  await box.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('list', { name: 'Timeline' })).toContainText('Send the onboarding checklist')

  await page.getByRole('link', { name: 'Dashboard' }).click()
  const row = section(page, 'Due by Sunday').getByRole('listitem').filter({ hasText: 'Send the onboarding checklist' })
  await expect(row).toContainText('2026-11-21')
  await expect(row.getByRole('link', { name: contacts[0].name })).toBeVisible()
})
