import type { APIRequestContext, Page } from '@playwright/test'
import { expect, getJson, test } from './fixtures'

type Ref = { id: number; name: string }
type Deal = { id: number; name: string; stage: string; organization: Ref | null; main_contact: Ref | null }
type Entry = { kind: string; id: number; description: string | null; deal: Ref | null }

const timeline = (page: Page) => page.getByRole('list', { name: 'Timeline' })
const entries = (page: Page) => timeline(page).getByRole('listitem')
const toast = (page: Page) => page.locator('[data-sonner-toast]')
const history = (page: Page) => page.getByRole('list', { name: 'History' }).getByRole('listitem')
// The sample data's made-up teammates (backend/app/seed/generate.py). One has no display name.
const TEAMMATE = '(Riley Chen|Morgan Adler|Nora Quinn|Ravi Shah|tom\\.becker@example\\.com)'

async function openDealWithContact(api: APIRequestContext, stage = 'proposal'): Promise<Deal> {
  const deals = await getJson<Deal[]>(api, 'deals')
  return deals.find((d) => d.stage === stage && d.main_contact && d.organization)!
}

async function logActivity(page: Page, type: 'Note' | 'Call' | 'Email', description: string, followUp?: string) {
  const box = page.getByRole('form', { name: 'Log activity' })
  await box.getByRole('radio', { name: type }).click()
  await box.getByRole('textbox', { name: 'Description' }).fill(description)
  if (followUp) await box.getByLabel('Follow-up date').fill(followUp)
  await box.getByRole('button', { name: 'Save' }).click()
  await expect(box.getByRole('textbox', { name: 'Description' })).toHaveValue('')
}

test("an organization's page lists and links its contacts and deals", async ({ page, api }) => {
  const orgs = await getJson<Ref[]>(api, 'organizations')
  const org = orgs.find((o) => o.name === 'Halden Freight')!
  const detail = await getJson<{ website: string; contacts: Ref[]; deals: Ref[] }>(api, `organizations/${org.id}`)

  await page.goto(`/organizations/${org.id}`)
  await expect(page.getByRole('heading', { name: 'Halden Freight' })).toBeVisible()
  const website = page.getByRole('link', { name: 'haldenfreight.example' })
  await expect(website).toHaveAttribute('href', /^https:\/\//)
  await expect(website).toHaveAttribute('href', 'https://haldenfreight.example')

  const contacts = page.getByRole('list', { name: 'Contacts' })
  for (const contact of detail.contacts) {
    await expect(contacts.getByRole('link', { name: contact.name })).toHaveAttribute('href', `/contacts/${contact.id}`)
  }
  const deals = page.getByRole('list', { name: 'Deals' })
  for (const deal of detail.deals) {
    await expect(deals.getByRole('link', { name: deal.name })).toHaveAttribute('href', `/deals/${deal.id}`)
  }
  await contacts.getByRole('link', { name: detail.contacts[0].name }).click()
  await expect(page.getByRole('heading', { name: detail.contacts[0].name })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Halden Freight' })).toBeVisible()
})

test("a new deal's timeline is empty", async ({ page, api }) => {
  const orgs = await getJson<Ref[]>(api, 'organizations')
  const created = await (
    await api.post('deals', { data: { name: 'Fresh deal', organization_id: orgs[0].id, value: 1000 } })
  ).json()
  await page.goto(`/deals/${created.id}`)
  await expect(page.getByText('No activity yet. Log the first one above.')).toBeVisible()
})

test('a call with a follow-up shows on the deal, its main contact and the dashboard, and can be ticked and unticked', async ({
  page,
  api,
}) => {
  const deal = await openDealWithContact(api)
  await page.goto(`/deals/${deal.id}`)
  await logActivity(page, 'Call', 'Called about the rollout plan', '2026-11-21')

  const top = entries(page).first()
  await expect(top).toContainText('Called about the rollout plan')
  await expect(top).toContainText('2026-11-19 14:30')
  await expect(top).toContainText('Follow up 2026-11-21')

  // On the main contact's timeline, labeled with the deal
  await page.goto(`/contacts/${deal.main_contact!.id}`)
  const onContact = entries(page).filter({ hasText: 'Called about the rollout plan' })
  await expect(onContact).toContainText(`on deal: ${deal.name}`)
  await expect(onContact.getByRole('link', { name: deal.name })).toHaveAttribute('href', `/deals/${deal.id}`)

  // On the dashboard: mark it done there, and it leaves the list
  await page.getByRole('link', { name: 'Dashboard' }).click()
  const due = page.getByRole('region', { name: 'Due by Sunday' })
  const row = due.getByRole('listitem').filter({ hasText: 'Called about the rollout plan' })
  await expect(row).toContainText('2026-11-21')
  await expect(row.getByRole('link', { name: deal.name })).toBeVisible()
  // A click, not check(): the row leaves the list as soon as it's ticked
  await row.getByRole('checkbox', { name: 'Mark done: Called about the rollout plan' }).click()
  await expect(row).toHaveCount(0)
  await page.reload()
  await expect(due.getByRole('listitem').filter({ hasText: 'Called about the rollout plan' })).toHaveCount(0)

  // Untick it on the timeline, and it's back on the dashboard
  await page.goto(`/deals/${deal.id}`)
  const entry = entries(page).filter({ hasText: 'Called about the rollout plan' })
  await expect(entry.getByRole('checkbox')).toBeChecked()
  await expect(entry).toContainText('Follow up 2026-11-21, done')
  await entry.getByRole('checkbox').uncheck()
  await expect(entry.getByRole('checkbox')).not.toBeChecked()
  await expect
    .poll(async () =>
      (await getJson<Entry[]>(api, `deals/${deal.id}/timeline`)).find(
        (e) => e.description === 'Called about the rollout plan',
      ),
    )
    .toMatchObject({ follow_up_done: false })
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(due.getByRole('listitem').filter({ hasText: 'Called about the rollout plan' })).toHaveCount(1)
})

test("a contact's own activity shows only on that contact", async ({ page, api }) => {
  const deal = await openDealWithContact(api)
  const contactId = deal.main_contact!.id
  await page.goto(`/contacts/${contactId}`)
  await logActivity(page, 'Note', 'Prefers calls after lunch')
  await expect(entries(page).first()).toContainText('Prefers calls after lunch')
  await expect(entries(page).first()).not.toContainText('on deal')

  const dealTimeline = await getJson<Entry[]>(api, `deals/${deal.id}/timeline`)
  expect(dealTimeline.some((e) => e.description === 'Prefers calls after lunch')).toBe(false)
  await page.goto(`/deals/${deal.id}`)
  await expect(timeline(page)).not.toContainText('Prefers calls after lunch')
})

test('moving a deal with the stage bar adds "Moved from … to …"', async ({ page, api }) => {
  const deal = await openDealWithContact(api, 'proposal')
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Negotiation' }).click()
  await expect(toast(page)).toContainText(`${deal.name} moved to Negotiation.`)
  await expect(entries(page).first()).toContainText('Moved from Proposal to Negotiation')
  await expect(entries(page).first()).toContainText('2026-11-19 14:30 · Jane Park')
  await expect(history(page).first()).toHaveText('Changed stage and probability2026-11-19 14:30 · Jane Park')
  await expect(page.getByTestId('deal-probability')).toHaveText('75%')
  await expect(page.getByRole('list', { name: 'Stage' }).getByRole('button', { name: 'Negotiation' })).toHaveAttribute(
    'aria-current',
    'step',
  )
  // Stage changes have no menu
  await expect(entries(page).first().getByRole('button')).toHaveCount(0)

  // It's in recent activity too
  await page.getByRole('link', { name: 'Dashboard' }).click()
  const recent = page.getByRole('list', { name: 'Recent activity' }).getByRole('listitem').first()
  await expect(recent).toContainText('Moved from Proposal to Negotiation')
  await expect(recent.getByRole('link', { name: deal.name })).toHaveAttribute('href', `/deals/${deal.id}`)
})

test('edit an activity, then delete it', async ({ page, api }) => {
  const deal = await openDealWithContact(api)
  await page.goto(`/deals/${deal.id}`)
  await logActivity(page, 'Email', 'Sent the first draft')
  await entries(page).first().getByRole('button', { name: 'Actions for Sent the first draft' }).click()
  await page.getByRole('menuitem', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit activity' })
  await dialog.getByRole('textbox', { name: 'Description' }).fill('Sent the second draft')
  await dialog.getByLabel('Follow-up date').fill('2026-11-25')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(entries(page).first()).toContainText('Sent the second draft')
  await expect(entries(page).first()).toContainText('Follow up 2026-11-25')

  await entries(page).first().getByRole('button', { name: 'Actions for Sent the second draft' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete activity' })
  await expect(confirm).toContainText("Delete this activity? This can't be undone.")
  await confirm.getByRole('button', { name: 'Delete activity' }).click()
  await expect(confirm).toBeHidden()
  await expect(timeline(page)).not.toContainText('Sent the second draft')
  await page.reload()
  await expect(timeline(page)).not.toContainText('Sent the second draft')
})

test("changing a deal's main contact moves its history", async ({ page, api }) => {
  const deal = await openDealWithContact(api)
  const old = deal.main_contact!
  const before = await getJson<Entry[]>(api, `deals/${deal.id}/timeline`)
  expect(before.length).toBeGreaterThan(0)
  const contacts = await getJson<Ref[]>(api, 'contacts')
  const other = contacts.find((c) => c.id !== old.id && c.name !== old.name)!

  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Edit' }).click()
  const dialog = page.getByRole('dialog', { name: 'Edit deal' })
  await dialog.getByRole('combobox', { name: 'Main contact' }).click()
  await page.getByRole('option', { name: other.name, exact: true }).click()
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByTestId('deal-contact')).toHaveText(other.name)

  await page.goto(`/contacts/${other.id}`)
  await expect(timeline(page).getByText(`on deal: ${deal.name}`).first()).toBeVisible()
  const moved = (await getJson<Entry[]>(api, `contacts/${other.id}/timeline`)).filter((e) => e.deal?.id === deal.id)
  expect(moved.length).toBe(before.length)
  const left = (await getJson<Entry[]>(api, `contacts/${old.id}/timeline`)).filter((e) => e.deal?.id === deal.id)
  expect(left).toEqual([])
})

test('deleting a record from its own page goes back to its list', async ({ page, api }) => {
  // The console check fails the test if the page asks for the deleted record again.
  const deal = await openDealWithContact(api)
  await page.goto(`/deals/${deal.id}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete deal' }).click()
  await expect(page).toHaveURL(/\/deals$/)
  await expect(toast(page).first()).toContainText(`${deal.name} deleted.`)

  const contact = deal.main_contact!
  await page.goto(`/contacts/${contact.id}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete contact' }).click()
  await expect(page).toHaveURL(/\/contacts$/)

  const org = deal.organization!
  await page.goto(`/organizations/${org.id}`)
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await page.getByRole('button', { name: 'Delete organization' }).click()
  await expect(page).toHaveURL(/\/organizations$/)
  await page.waitForLoadState('networkidle')
})

test('who added and last changed an organization, as two people', async ({ page, signInAs }) => {
  await page.goto('/organizations')
  await page.getByRole('button', { name: 'New organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'New organization' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Fjord Analytics')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await page.getByRole('link', { name: 'Fjord Analytics' }).click()
  const added = page.getByText(/^Added /)
  await expect(added).toHaveText('Added 2026-11-19 by Jane Park')

  await signInAs(page, 'sam')
  await page.getByRole('button', { name: 'Edit' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit organization' })
  await edit.getByRole('textbox', { name: 'Notes' }).fill('Met at the trade fair')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(added).toHaveText('Added 2026-11-19 by Jane Park · Changed 2026-11-19 by Sam Lee')
  await expect(history(page)).toHaveText([
    'Changed notes2026-11-19 14:30 · Sam Lee',
    'Added2026-11-19 14:30 · Jane Park',
  ])
  await expect(page.getByText('1 change', { exact: true })).toBeVisible()

  // Saving with nothing changed adds nothing
  await page.getByRole('button', { name: 'Edit' }).click()
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(history(page)).toHaveCount(2)
})

test("a contact's history names the fields each save changed", async ({ page, api, signInAs }) => {
  const deal = await openDealWithContact(api, 'negotiation')
  const contact = deal.main_contact!
  await page.goto(`/contacts/${contact.id}`)
  await expect(history(page).last()).toHaveText(new RegExp(`^Added\\S+ \\d\\d:\\d\\d · ${TEAMMATE}$`))
  const before = await history(page).count()

  await signInAs(page, 'sam')
  await page.getByRole('button', { name: 'Edit' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit contact' })
  await edit.getByRole('textbox', { name: 'Phone' }).fill('+1 555 0100')
  await edit.getByRole('textbox', { name: 'Job title' }).fill('Head of Fleet')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(history(page).first()).toHaveText('Changed phone and job title2026-11-19 14:30 · Sam Lee')
  await expect(history(page)).toHaveCount(before + 1)
  await expect(history(page).last()).toHaveText(new RegExp(`^Added\\S+ \\d\\d:\\d\\d · ${TEAMMATE}$`))
})

test('an activity logged as Sam Lee shows his name on the timeline, and sample records show the made-up teammates', async ({
  page,
  api,
  signInAs,
}) => {
  const deal = await openDealWithContact(api)
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByText(/^Added /)).toHaveText(
    new RegExp(`^Added \\S+ by ${TEAMMATE}( · Changed \\S+ by ${TEAMMATE})?$`),
  )
  for (const entry of await entries(page).all()) await expect(entry).toContainText(new RegExp(` · ${TEAMMATE}`))
  // Its history: the moves that took it to Proposal, by the teammates, then who added it
  await expect(history(page).filter({ hasText: 'Changed stage and probability' })).toHaveCount(2)
  for (const line of await history(page).all()) await expect(line).toHaveText(new RegExp(` · ${TEAMMATE}$`))

  await signInAs(page, 'sam')
  await logActivity(page, 'Note', 'Asked for the security review')
  await expect(entries(page).first()).toContainText('Asked for the security review')
  await expect(entries(page).first()).toContainText('2026-11-19 14:30 · Sam Lee')
})
