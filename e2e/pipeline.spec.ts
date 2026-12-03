import type { APIRequestContext, Page } from '@playwright/test'
import { drag, expect, getJson, pointIn, test } from './fixtures'

type Deal = {
  id: number
  name: string
  stage: string
  value: number
  probability: number
  close_date: string | null
  days_late: number | null
  set_by_hand: boolean
  organization: { id: number; name: string } | null
  main_contact: { id: number; name: string } | null
}
type Column = { stage: string; count: number; value: number; expected_revenue: number; deals: Deal[] }
type Board = {
  columns: Column[]
  summary: { open_value: number; open_count: number; expected_revenue: number; late: number }
}

const NAMES: Record<string, string> = {
  new: 'New',
  qualified: 'Qualified',
  proposal: 'Proposal',
  negotiation: 'Negotiation',
  won: 'Won',
  lost: 'Lost',
}
const USUAL: Record<string, number> = { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }
const money = (n: number) => `$${n.toLocaleString('en-US')}`
const total = (deals: { value: number; probability: number }[]) =>
  Math.floor((deals.reduce((sum, d) => sum + d.value * d.probability, 0) + 50) / 100)

const board = (api: APIRequestContext) => getJson<Board>(api, 'pipeline')
const columnOf = (b: Board, stage: string) => b.columns.find((c) => c.stage === stage)!
const region = (page: Page, stage: string) => page.getByRole('region', { name: NAMES[stage], exact: true })
const card = (page: Page, id: number) => page.locator(`[data-deal-id="${id}"]`)
const cardIds = async (page: Page, stage: string) =>
  await region(page, stage)
    .locator('[data-deal-id]')
    .evaluateAll((els) => els.map((e) => Number(e.getAttribute('data-deal-id'))))
const toast = (page: Page) => page.locator('[data-sonner-toast]')

/** Drags a card onto the upper part of another card, so it lands just before it,
 *  or onto the lower part with below: true. With no target, onto the column's first card. */
async function dragTo(page: Page, id: number, stage: string, targetId?: number, below = false) {
  await card(page, id).scrollIntoViewIfNeeded()
  const from = await pointIn(page, card(page, id))
  const target = targetId ? card(page, targetId) : region(page, stage).locator('[data-deal-id]').first()
  await target.scrollIntoViewIfNeeded()
  const to = await pointIn(page, target, below ? 0.75 : 0.25)
  await drag(page, from, to)
}

test('drag a card to another column: totals change, and it stays after a refresh', async ({ page, api }) => {
  const before = await board(api)
  const deal = columnOf(before, 'new').deals[0]
  const target = columnOf(before, 'proposal')

  await page.goto('/pipeline')
  await dragTo(page, deal.id, 'proposal', target.deals[0].id)

  // The card moves, and the totals change at once.
  await expect(region(page, 'proposal').locator('[data-deal-id]').first()).toHaveAttribute(
    'data-deal-id',
    String(deal.id),
  )
  await expect(region(page, 'proposal').getByTestId('column-value')).toHaveText(money(target.value + deal.value))
  await expect(region(page, 'new').getByTestId('column-value')).toHaveText(
    money(columnOf(before, 'new').value - deal.value),
  )
  const open = before.columns
    .filter((c) => ['new', 'qualified', 'proposal', 'negotiation'].includes(c.stage))
    .flatMap((c) => c.deals)
  const expected = total(open.map((d) => (d.id === deal.id ? { ...d, probability: 50 } : d)))
  await expect(page.getByTestId('expected-revenue')).toHaveText(money(expected))
  await expect(page.getByTestId('open-pipeline')).toHaveText(money(before.summary.open_value))
  await expect(card(page, deal.id)).toContainText('50%')
  await expect(toast(page)).toContainText(`${deal.name} moved to Proposal.`)

  await page.reload()
  await expect(region(page, 'proposal').locator('[data-deal-id]').first()).toHaveAttribute(
    'data-deal-id',
    String(deal.id),
  )

  // The Deals table shows the new stage and probability.
  await page.goto(`/deals?q=${encodeURIComponent(deal.name)}`)
  const row = page.getByRole('row').filter({ hasText: deal.organization!.name }).filter({ hasText: deal.name })
  await expect(row).toContainText('Proposal')
  await expect(row).toContainText('50%')
})

test('drop a card higher in its own column, and it stays there', async ({ page, api }) => {
  const before = columnOf(await board(api), 'qualified')
  const [first, second, third] = before.deals
  await page.goto('/pipeline')
  await dragTo(page, third.id, 'qualified', first.id)
  await expect
    .poll(() => cardIds(page, 'qualified'))
    .toEqual([third.id, first.id, second.id, ...before.deals.slice(3).map((d) => d.id)])
  await expect(toast(page)).toHaveCount(0)

  await page.reload()
  await expect
    .poll(() => cardIds(page, 'qualified'))
    .toEqual([third.id, first.id, second.id, ...before.deals.slice(3).map((d) => d.id)])
  const after = columnOf(await board(api), 'qualified').deals.find((d) => d.id === third.id)!
  expect(after.probability).toBe(third.probability)
})

test('move a card with the keyboard', async ({ page, api }) => {
  const before = await board(api)
  const deal = columnOf(before, 'new').deals[0]
  await page.goto('/pipeline')
  await card(page, deal.id).focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(200)
  await page.keyboard.press('Space')
  await expect(toast(page)).toContainText(`${deal.name} moved to Qualified.`)
  await expect(region(page, 'qualified').locator(`[data-deal-id="${deal.id}"]`)).toBeVisible()

  await page.reload()
  await expect(region(page, 'qualified').locator(`[data-deal-id="${deal.id}"]`)).toBeVisible()
  const moved = await getJson<Deal>(api, `deals/${deal.id}`)
  expect([moved.stage, moved.probability]).toEqual(['qualified', 25])

  // Enter opens the deal
  await card(page, deal.id).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`))
})

test('a probability set by hand is kept within its column and reset by a stage change', async ({ page, api }) => {
  const deal = columnOf(await board(api), 'qualified').deals.find((d) => !d.set_by_hand)!
  await page.goto(`/deals?q=${encodeURIComponent(deal.name)}`)
  await page
    .getByRole('row')
    .filter({ hasText: deal.organization!.name })
    .getByRole('button', { name: `Edit ${deal.name}` })
    .click()
  await page.getByRole('textbox', { name: 'Probability (%)' }).fill('35')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.goto('/pipeline')
  const the = card(page, deal.id)
  await expect(the).toContainText('35%')
  await expect(the.getByTitle('Set by hand')).toBeVisible()

  // Within its column: kept
  const order = await cardIds(page, 'qualified')
  const next = order[order.indexOf(deal.id) + 1]
  await dragTo(page, deal.id, 'qualified', next, true)
  await expect.poll(async () => (await cardIds(page, 'qualified')).indexOf(deal.id)).toBe(order.indexOf(deal.id) + 1)
  await page.waitForLoadState('networkidle')
  await page.reload()
  await expect(card(page, deal.id)).toContainText('35%')
  expect((await getJson<Deal>(api, `deals/${deal.id}`)).probability).toBe(35)

  // To another column: reset to the usual probability
  await dragTo(page, deal.id, 'negotiation')
  await expect(toast(page)).toContainText(`${deal.name} moved to Negotiation.`)
  await expect(card(page, deal.id)).toContainText('75%')
  await expect(card(page, deal.id).getByTitle('Set by hand')).toHaveCount(0)
  expect((await getJson<Deal>(api, `deals/${deal.id}`)).probability).toBe(75)
})

test('drag to Won: the message, the close date and the customer', async ({ page, api }) => {
  const contacts = await getJson<{ id: number; status: string }[]>(api, 'contacts')
  const leads = new Set(contacts.filter((c) => c.status !== 'customer').map((c) => c.id))
  const deal = columnOf(await board(api), 'negotiation').deals.find(
    (d) => d.main_contact && leads.has(d.main_contact.id),
  )!
  expect(deal).toBeDefined()

  await page.goto('/pipeline')
  await dragTo(page, deal.id, 'won')
  await expect(toast(page)).toContainText(
    `${deal.name} won. Close date set to 2026-11-19. ${deal.main_contact!.name} is now a customer.`,
  )
  await expect(region(page, 'won').locator(`[data-deal-id="${deal.id}"]`)).toContainText('2026-11-19')
  const contact = await getJson<{ status: string }>(api, `contacts/${deal.main_contact!.id}`)
  expect(contact.status).toBe('customer')
})

test('add a deal with a column\'s "+", and it goes to the top at that stage', async ({ page }) => {
  await page.goto('/pipeline')
  await page.getByRole('button', { name: 'Add a deal at Negotiation' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await expect(dialog.getByRole('combobox', { name: 'Stage' })).toHaveText('Negotiation')
  await expect(dialog.getByRole('textbox', { name: 'Probability (%)' })).toHaveValue('75')
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Harbour sensors')
  await dialog.getByRole('combobox', { name: 'Organization' }).click()
  await page.getByRole('option', { name: 'Corran Shipping' }).click()
  await dialog.getByRole('textbox', { name: 'Value ($)' }).fill('18000')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(region(page, 'negotiation').locator('[data-deal-id]').first()).toContainText('Harbour sensors')
})

test('a deal added at Won with a close date before this quarter says it is in Deals', async ({ page, api }) => {
  await page.goto('/pipeline')
  // The board loads after the sign-in is checked, so wait for its cards first.
  await expect(region(page, 'won').locator('[data-deal-id]').first()).toBeVisible()
  const before = await cardIds(page, 'won')
  await page.getByRole('button', { name: 'Add a deal at Won' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Old harbour win')
  await dialog.getByRole('combobox', { name: 'Organization' }).click()
  await page.getByRole('option', { name: 'Corran Shipping' }).click()
  await dialog.getByRole('textbox', { name: 'Value ($)' }).fill('9000')
  await dialog.getByLabel('Close date').fill('2026-06-30')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(toast(page)).toContainText(
    "Old harbour win saved. It closed outside this quarter, so it's in Deals, not on the Pipeline.",
  )
  expect(await cardIds(page, 'won')).toEqual(before)
  const saved = (await getJson<Deal[]>(api, 'deals')).find((d) => d.name === 'Old harbour win')!
  expect(saved).toMatchObject({ stage: 'won', close_date: '2026-06-30' })
})

test('late deals stand out on cards and in Deals', async ({ page, api }) => {
  const b = await board(api)
  const late = b.columns.flatMap((c) => c.deals).filter((d) => d.days_late !== null)
  expect(late.length).toBe(b.summary.late)
  expect(late.length).toBeGreaterThanOrEqual(3)

  await page.goto('/pipeline')
  await expect(page.getByTestId('running-late')).toHaveText(String(late.length))
  for (const deal of late) {
    await expect(card(page, deal.id)).toContainText(`Late · ${deal.days_late} days`)
  }
  await page.goto('/deals')
  for (const deal of late) {
    const row = page
      .getByRole('row')
      .filter({ hasText: deal.name })
      .filter({ hasText: `Late · ${deal.days_late} days` })
    await expect(row.first()).toBeVisible()
  }
})

test('search filters the cards, and the totals still count every deal', async ({ page, api }) => {
  const b = await board(api)
  const all = b.columns.flatMap((c) => c.deals)
  const orgName = columnOf(b, 'new').deals[0].organization!.name
  const word = orgName.toLowerCase()
  const matching = all.filter((d) =>
    [d.name, d.organization?.name, d.main_contact?.name].some((t) => t?.toLowerCase().includes(word)),
  )
  expect(matching.length).toBeGreaterThan(0)

  await page.goto('/pipeline')
  await page.getByRole('searchbox', { name: 'Search deals' }).fill(orgName)
  await expect(page.locator('[data-deal-id]')).toHaveCount(matching.length)
  await expect(
    page.getByText(`Showing ${matching.length} of ${all.length} deals. Totals include all of them.`),
  ).toBeVisible()
  await expect(page.getByTestId('open-pipeline')).toHaveText(money(b.summary.open_value))
  await expect(region(page, 'new').getByTestId('column-value')).toHaveText(money(columnOf(b, 'new').value))
})

test('with a search on, a dropped card lands in the right place among the hidden ones', async ({ page, api }) => {
  // Two "Zephyr" deals in New, with two other cards between them.
  const orgs = await getJson<{ id: number; name: string }[]>(api, 'organizations')
  const make = async (name: string) =>
    (await (await api.post('deals', { data: { name, organization_id: orgs[0].id, value: 5000 } })).json()) as Deal
  const first = await make('Zephyr one')
  const second = await make('Zephyr two') // now at the top, above Zephyr one
  await api.post(`deals/${first.id}/move`, { data: { stage: 'new', index: 3 } })
  const before = columnOf(await board(api), 'new').deals.map((d) => d.id)
  expect(before.slice(0, 4)).toEqual([second.id, before[1], before[2], first.id])

  await page.goto('/pipeline?q=Zephyr')
  await expect.poll(() => cardIds(page, 'new')).toEqual([second.id, first.id])
  // Drop Zephyr two just below Zephyr one: it lands just after it, after the hidden cards.
  await dragTo(page, second.id, 'new', first.id, true)
  await expect.poll(() => cardIds(page, 'new')).toEqual([first.id, second.id])

  await expect
    .poll(async () =>
      columnOf(await board(api), 'new')
        .deals.map((d) => d.id)
        .slice(0, 4),
    )
    .toEqual([before[1], before[2], first.id, second.id])
  await page.goto('/pipeline')
  await expect
    .poll(async () => (await cardIds(page, 'new')).slice(0, 4))
    .toEqual([before[1], before[2], first.id, second.id])
})

test('a failed save puts the card back, with a message', async ({ page, api, consoleErrors }) => {
  consoleErrors.allow(/status of 500/)
  const before = await board(api)
  const deal = columnOf(before, 'new').deals[0]
  await page.route('**/api/deals/*/move', (route) =>
    route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: '{"detail":"Something went wrong on the server."}',
    }),
  )
  await page.goto('/pipeline')
  await dragTo(page, deal.id, 'proposal')
  await expect(toast(page)).toContainText(`Couldn't move ${deal.name}. It's back where it was.`)
  await expect(region(page, 'new').locator(`[data-deal-id="${deal.id}"]`)).toBeVisible()
  await expect(region(page, 'proposal').locator(`[data-deal-id="${deal.id}"]`)).toHaveCount(0)
  await expect(region(page, 'new').getByTestId('column-value')).toHaveText(money(columnOf(before, 'new').value))
})

test('"See all in Deals" opens Deals searched for Won', async ({ page, api }) => {
  const deals = await getJson<Deal[]>(api, 'deals')
  const stageNames = NAMES
  const shown = (d: Deal) =>
    [d.name, d.organization?.name ?? 'No organization', d.main_contact?.name, stageNames[d.stage]]
      .join(' ')
      .toLowerCase()
  const expected = deals.filter((d) => shown(d).includes('won')).length
  await page.goto('/pipeline')
  await region(page, 'won').getByRole('link', { name: 'See all in Deals' }).click()
  await expect(page).toHaveURL(/\/deals\?q=Won$/)
  await expect(page.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('Won')
  await expect(page.getByText(`${expected} of ${deals.length} deals`)).toBeVisible()
  expect(USUAL.won).toBe(100)
})

test("a move on the board names who made it, on the deal's timeline and in its history", async ({
  page,
  api,
  signInAs,
}) => {
  const deal = columnOf(await board(api), 'new').deals[0]
  await page.goto('/pipeline')
  await signInAs(page, 'sam')
  await expect(card(page, deal.id)).toBeVisible()
  await dragTo(page, deal.id, 'qualified')
  await expect(toast(page)).toContainText(`${deal.name} moved to Qualified.`)

  await page.goto(`/deals/${deal.id}`)
  const timeline = page.getByRole('list', { name: 'Timeline' }).getByRole('listitem')
  await expect(timeline.first()).toContainText('Moved from New to Qualified')
  await expect(timeline.first()).toContainText('2026-11-19 14:30 · Sam Lee')
  const history = page.getByRole('list', { name: 'History' }).getByRole('listitem')
  await expect(history.first()).toHaveText('Changed stage and probability2026-11-19 14:30 · Sam Lee')
  await expect(page.getByText(/^Added /)).toContainText('· Changed 2026-11-19 by Sam Lee')
})
