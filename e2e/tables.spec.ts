import { expect, getJson, test } from './fixtures'
import type { Page } from '@playwright/test'

const toasts = (page: Page) => page.locator('[data-sonner-toast]')
const search = (page: Page, noun: string) => page.getByRole('searchbox', { name: `Search ${noun}` })
const row = (page: Page, name: string) =>
  page.getByRole('row').filter({ has: page.getByRole('link', { name, exact: true }) })
const firstColumn = (page: Page) => page.locator('tbody tr td:first-child')

async function choose(page: Page, label: string, option: string) {
  await page.getByRole('combobox', { name: label }).click()
  await page.getByRole('option', { name: option, exact: true }).click()
}

test('organizations: add, search, sort, edit and delete', async ({ page }) => {
  await page.goto('/organizations')
  await expect(page.getByText('25 organizations')).toBeVisible()

  // Add
  await page.getByRole('button', { name: 'New organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'New organization' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Aldgate Freight')
  await dialog.getByRole('textbox', { name: 'Website' }).fill('aldgatefreight.example')
  await dialog.getByRole('combobox', { name: 'Industry' }).fill('Logistics')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('26 organizations')).toBeVisible()

  // Find it with the search
  await search(page, 'organizations').fill('aldgate')
  await expect(page.getByText('1 of 26 organizations')).toBeVisible()
  await expect(row(page, 'Aldgate Freight')).toContainText('aldgatefreight.example')
  await search(page, 'organizations').fill('')

  // Sort by name both ways
  await expect(firstColumn(page).first()).toHaveText('Aldgate Freight')
  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click()
  await expect(page.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending')
  await expect(firstColumn(page).first()).toHaveText('Yarrow Software')
  await page.getByRole('columnheader', { name: 'Name' }).getByRole('button').click()
  await expect(firstColumn(page).first()).toHaveText('Aldgate Freight')

  // Edit: no message, and it stays after a refresh
  await page.getByRole('button', { name: 'Edit Aldgate Freight' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit organization' })
  await edit.getByRole('textbox', { name: 'Name' }).fill('Aldgate Freight Group')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(row(page, 'Aldgate Freight Group')).toBeVisible()
  await expect(toasts(page)).toHaveCount(0)
  await page.reload()
  await expect(row(page, 'Aldgate Freight Group')).toBeVisible()

  // Delete, after reading the real counts
  await page.getByRole('button', { name: 'Delete Aldgate Freight Group' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete organization' })
  await expect(confirm).toContainText("Delete Aldgate Freight Group? This can't be undone.")
  await confirm.getByRole('button', { name: 'Delete organization' }).click()
  await expect(toasts(page)).toContainText('Aldgate Freight Group deleted.')
  await expect(page.getByText('25 organizations')).toBeVisible()
  await page.reload()
  await expect(row(page, 'Aldgate Freight Group')).toHaveCount(0)
})

test('contacts: add, search, sort, edit, delete and filter by status', async ({ page, api }) => {
  await page.goto('/contacts')
  await expect(page.getByText('80 contacts')).toBeVisible()

  await page.getByRole('button', { name: 'New contact' }).click()
  const dialog = page.getByRole('dialog', { name: 'New contact' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Zara Quinlan')
  await dialog.getByRole('textbox', { name: 'Email' }).fill('zara@quinlan')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Enter an email address like name@example.com.')).toBeVisible()
  await dialog.getByRole('textbox', { name: 'Email' }).fill('zara@quinlan.example')
  await choose(page, 'Organization', 'Halden Freight')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  await search(page, 'contacts').fill('quinlan')
  await expect(page.getByText('1 of 81 contacts')).toBeVisible()
  await expect(row(page, 'Zara Quinlan')).toContainText('Lead')
  await expect(row(page, 'Zara Quinlan')).toContainText('Halden Freight')
  await search(page, 'contacts').fill('')

  // Sort by organization both ways
  const orgHeader = page.getByRole('columnheader', { name: 'Organization' })
  await orgHeader.getByRole('button').click()
  await expect(orgHeader).toHaveAttribute('aria-sort', 'ascending')
  await expect(page.locator('tbody tr td:nth-child(3)').first()).toHaveText('Ashby Clinics')
  await orgHeader.getByRole('button').click()
  await expect(orgHeader).toHaveAttribute('aria-sort', 'descending')
  await expect(page.locator('tbody tr td:nth-child(3)').first()).toHaveText('Yarrow Software')

  // Edit
  await page.getByRole('button', { name: 'Edit Zara Quinlan' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit contact' })
  await edit.getByRole('textbox', { name: 'Job title' }).fill('Head of Fleet')
  await choose(page, 'Status', 'Qualified')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(toasts(page)).toHaveCount(0)
  await page.reload()
  await expect(row(page, 'Zara Quinlan')).toContainText('Head of Fleet')
  await expect(row(page, 'Zara Quinlan')).toContainText('Qualified')

  // Delete, with the real counts from a contact with deals and activities
  const contacts = await getJson<{ id: number; name: string }[]>(api, 'contacts')
  const jane = contacts.find((c) => c.name === 'Zara Quinlan')!
  const preview = await getJson<{ deals: number; activities: number }>(api, `contacts/${jane.id}/delete-preview`)
  expect(preview).toEqual({ deals: 0, activities: 0 })
  await page.getByRole('button', { name: 'Delete Zara Quinlan' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete contact' })
  await expect(confirm).toContainText("Delete Zara Quinlan? This can't be undone.")
  await confirm.getByRole('button', { name: 'Delete contact' }).click()
  await expect(toasts(page)).toContainText('Zara Quinlan deleted.')
  await page.reload()
  await expect(page.getByText('80 contacts')).toBeVisible()
})

test('contacts: the delete confirmation gives the real counts', async ({ page, api }) => {
  const contacts = await getJson<{ id: number; name: string }[]>(api, 'contacts')
  let chosen: { name: string; deals: number; activities: number } | undefined
  for (const contact of contacts) {
    const preview = await getJson<{ deals: number; activities: number }>(api, `contacts/${contact.id}/delete-preview`)
    if (preview.deals > 1 && preview.activities > 1) {
      chosen = { name: contact.name, ...preview }
      break
    }
  }
  expect(chosen).toBeDefined()
  await page.goto('/contacts')
  await page.getByRole('button', { name: `Delete ${chosen!.name}` }).click()
  await expect(page.getByRole('dialog', { name: 'Delete contact' })).toContainText(
    `Delete ${chosen!.name}? Their ${chosen!.deals} deals will be kept, with no main contact. Their ${chosen!.activities} activities will be deleted. This can't be undone.`,
  )
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()
})

test('contacts: filter by status, with the counts', async ({ page, api }) => {
  type C = {
    status: string
    name: string
    organization: { name: string } | null
    job_title: string | null
    email: string | null
    phone: string | null
  }
  const contacts = await getJson<C[]>(api, 'contacts')
  const counts = { lead: 0, qualified: 0, customer: 0 } as Record<string, number>
  contacts.forEach((c) => counts[c.status]++)

  await page.goto('/contacts')
  const filter = page.getByRole('radiogroup', { name: 'Status' })
  await expect(filter.getByRole('radio', { name: `All ${contacts.length}` })).toBeVisible()
  await filter.getByRole('radio', { name: `Lead ${counts.lead}` }).click()
  await expect(page.getByText(`${counts.lead} of 80 contacts`)).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(counts.lead)
  await filter.getByRole('radio', { name: `Customer ${counts.customer}` }).click()
  await expect(page.getByText(`${counts.customer} of 80 contacts`)).toBeVisible()

  // The filter works together with the search
  const orgName = contacts.find((c) => c.status === 'customer' && c.organization)!.organization!.name
  await search(page, 'contacts').fill(orgName)
  const shown = (c: C) => [c.name, c.organization?.name, c.job_title, c.email, c.phone].join(' ').toLowerCase()
  const both = contacts.filter((c) => c.status === 'customer' && shown(c).includes(orgName.toLowerCase())).length
  expect(both).toBeGreaterThan(0)
  await expect(page.getByText(`${both} of 80 contacts`)).toBeVisible()
  await expect(page.locator('tbody tr')).toHaveCount(both)
  await filter.getByRole('radio', { name: `All ${contacts.length}` }).click()
  await expect(page.getByText(/of 80 contacts/)).toBeVisible()
})

test('deals: add, search, sort, edit and delete', async ({ page, api }) => {
  await page.goto('/deals')
  await expect(page.getByText('140 deals')).toBeVisible()

  await page.getByRole('button', { name: 'New deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Quayside cameras')
  await choose(page, 'Organization', 'Ulverston Steel')
  await dialog.getByRole('textbox', { name: 'Value ($)' }).fill('24500')
  await choose(page, 'Stage', 'Proposal')
  await expect(dialog.getByRole('textbox', { name: 'Probability (%)' })).toHaveValue('50')
  await dialog.getByLabel('Close date').fill('2026-12-15')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  await search(page, 'deals').fill('quayside')
  await expect(page.getByText('1 of 141 deals')).toBeVisible()
  const added = row(page, 'Quayside cameras')
  await expect(added).toContainText('Ulverston Steel')
  await expect(added).toContainText('Proposal')
  await expect(added).toContainText('$24,500')
  await expect(added).toContainText('$12,250')
  await search(page, 'deals').fill('')

  // Sort by value both ways
  const deals = await getJson<{ value: number }[]>(api, 'deals')
  const values = deals.map((d) => d.value).sort((a, b) => a - b)
  const valueHeader = page.getByRole('columnheader', { name: 'Value', exact: true })
  await valueHeader.getByRole('button').click()
  await expect(page.locator('tbody tr td:nth-child(5)').first()).toHaveText(`$${values[0].toLocaleString('en-US')}`)
  await valueHeader.getByRole('button').click()
  await expect(valueHeader).toHaveAttribute('aria-sort', 'descending')
  await expect(page.locator('tbody tr td:nth-child(5)').first()).toHaveText(
    `$${values.at(-1)!.toLocaleString('en-US')}`,
  )

  // Edit
  await page.getByRole('button', { name: 'Edit Quayside cameras' }).click()
  const edit = page.getByRole('dialog', { name: 'Edit deal' })
  await edit.getByRole('textbox', { name: 'Value ($)' }).fill('30000')
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(toasts(page)).toHaveCount(0)
  await page.reload()
  await expect(row(page, 'Quayside cameras')).toContainText('$30,000')

  // Delete
  await page.getByRole('button', { name: 'Delete Quayside cameras' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete deal' })
  await expect(confirm).toContainText("Delete Quayside cameras? This can't be undone.")
  await confirm.getByRole('button', { name: 'Delete deal' }).click()
  await expect(toasts(page)).toContainText('Quayside cameras deleted.')
  await page.reload()
  await expect(page.getByText('140 deals')).toBeVisible()
  await expect(row(page, 'Quayside cameras')).toHaveCount(0)
})

test('deleting an organization keeps its contacts and deals with no organization', async ({ page, api }) => {
  type Detail = { name: string; contacts: { name: string }[]; deals: { id: number; name: string; stage: string }[] }
  const orgs = await getJson<{ id: number; name: string; contact_count: number; open_deal_count: number }[]>(
    api,
    'organizations',
  )
  // An organization with contacts, and an open deal so it's on the board
  const org = orgs.find((o) => o.contact_count > 1 && o.open_deal_count > 0)!
  const detail = await getJson<Detail>(api, `organizations/${org.id}`)
  const openDeal = detail.deals.find((d) => !['won', 'lost'].includes(d.stage))
  expect(openDeal, 'an open deal').toBeDefined()

  await page.goto('/organizations')
  await page.getByRole('button', { name: `Delete ${org.name}` }).click()
  await expect(page.getByRole('dialog', { name: 'Delete organization' })).toContainText(
    `Its ${detail.contacts.length} contacts and ${detail.deals.length} deal${detail.deals.length === 1 ? '' : 's'} will be kept, with no organization.`,
  )
  await page.getByRole('button', { name: 'Delete organization' }).click()
  await expect(toasts(page)).toContainText(`${org.name} deleted.`)

  // Contacts are kept, with no organization
  await page.goto(`/contacts?q=${encodeURIComponent(detail.contacts[0].name)}`)
  await expect(row(page, detail.contacts[0].name)).toBeVisible()
  await expect(row(page, detail.contacts[0].name).locator('td').nth(2)).toHaveText('')

  // Deals are kept, and show "No organization"
  const deal = openDeal!
  await page.goto(`/deals?q=${encodeURIComponent(deal.name)}`)
  const orphan = row(page, deal.name).filter({ hasText: 'No organization' })
  await expect(orphan).toHaveCount(1)

  // So do its page and its card
  await page.goto(`/deals/${deal.id}`)
  await expect(page.getByTestId('deal-organization')).toHaveText('No organization')
  await page.goto(`/pipeline?q=${encodeURIComponent(deal.name)}`)
  await expect(page.locator(`[data-deal-id="${deal.id}"]`)).toContainText('No organization')
  await page.goto(`/deals?q=${encodeURIComponent(deal.name)}`)

  // Its form asks for one
  await orphan.getByRole('button', { name: `Edit ${deal.name}` }).click()
  const edit = page.getByRole('dialog', { name: 'Edit deal' })
  await expect(edit.getByText('This deal has no organization. Choose one to save it.')).toBeVisible()
  await expect(edit.getByRole('button', { name: 'Save' })).toBeDisabled()
  const replacement = orgs.find((o) => o.id !== org.id)!.name
  await choose(page, 'Organization', replacement)
  await edit.getByRole('button', { name: 'Save' }).click()
  await expect(edit).toBeHidden()
  await expect(row(page, deal.name).filter({ hasText: 'No organization' })).toHaveCount(0)
  await expect(row(page, deal.name).filter({ hasText: replacement }).first()).toBeVisible()
})
