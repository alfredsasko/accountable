import type { Page } from '@playwright/test'
import { expect, getJson, test } from './fixtures'

// search.md: the top bar's search finds organizations, contacts and deals by part of their name.
type Named = { id: number; name: string }

// By its placeholder, which still finds it while a dialog hides the rest of the page from the accessibility tree.
const box = (page: Page) => page.getByPlaceholder('Search organizations, contacts and deals')
const results = (page: Page) => page.getByRole('listbox', { name: 'Search results' })

/** A middle part of a name, in another case: "Halden Freight" gives "LDEN FR". */
function partOf(name: string): string {
  const part = name.slice(2, Math.min(name.length, 9))
  return part === part.toUpperCase() ? part.toLowerCase() : part.toUpperCase()
}

test('finds an organization, a contact and a deal by part of a name, in another case', async ({ page, api }) => {
  await page.goto('/')
  for (const kind of ['organizations', 'contacts', 'deals'] as const) {
    const record = (await getJson<Named[]>(api, kind))[3]
    await box(page).fill(partOf(record.name))
    const group = results(page).getByRole('group', { name: kind[0].toUpperCase() + kind.slice(1) })
    // Some sample names repeat, such as a deal per organization.
    await expect(group.getByRole('option', { name: new RegExp(record.name) }).first()).toBeVisible()
  }
})

test('"/" focuses the box, but not while typing in a form', async ({ page }) => {
  await page.goto('/pipeline')
  await expect(page.locator('[data-deal-id]').first()).toBeVisible()
  await page.keyboard.press('/')
  await expect(box(page)).toBeFocused()
  await expect(box(page)).toHaveValue('')

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'New organization' }).click()
  const name = page.getByRole('dialog', { name: 'New organization' }).getByRole('textbox', { name: 'Name' })
  await name.pressSequentially('a/b')
  await expect(name).toHaveValue('a/b')
  await expect(box(page)).not.toBeFocused()
})

test('the arrows and Enter open a record, and so does a click', async ({ page, api }) => {
  const deal = (await getJson<Named[]>(api, 'deals'))[0]
  const org = (await getJson<Named[]>(api, 'organizations'))[0]
  await page.goto('/')
  await box(page).fill(deal.name)
  const first = results(page).getByRole('option').first()
  await expect(first).toBeVisible()
  // Down to the deal's row: past any organizations and contacts that match too.
  const options = results(page).getByRole('option')
  const index = (await options.allTextContents()).findIndex((text) => text.startsWith(deal.name))
  for (let i = 0; i <= index; i++) await page.keyboard.press('ArrowDown')
  await expect(options.nth(index)).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: deal.name })).toBeVisible()
  await expect(box(page)).toHaveValue('')

  await box(page).fill(org.name)
  await results(page)
    .getByRole('option', { name: new RegExp(org.name) })
    .first()
    .click()
  await expect(page.getByRole('heading', { name: org.name })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/organizations/${org.id}`)
})

test('Escape closes the list and a second clears the box, and a search with no results says so', async ({ page }) => {
  await page.goto('/')
  await box(page).fill('zzqx')
  await expect(results(page)).toHaveText("No matches for 'zzqx'.")
  await page.keyboard.press('Escape')
  await expect(results(page)).toBeHidden()
  await expect(box(page)).toHaveValue('zzqx')
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveValue('')
})

test('a deal added a moment ago is found', async ({ page, api }) => {
  const org = (await getJson<Named[]>(api, 'organizations'))[0]
  await page.goto('/deals')
  await page.getByRole('button', { name: 'New deal' }).click()
  const dialog = page.getByRole('dialog', { name: 'New deal' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Quokka pilot')
  await dialog.getByRole('combobox', { name: 'Organization' }).click()
  await page.getByRole('option', { name: org.name, exact: true }).click()
  await dialog.getByRole('textbox', { name: 'Value ($)' }).fill('5000')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()

  await box(page).fill('QUOKKA')
  await expect(results(page).getByRole('option', { name: /Quokka pilot/ })).toBeVisible()
})

test('a record deleted while the list was closed is gone when the box is focused again', async ({ page, api }) => {
  const org = (await getJson<Named[]>(api, 'organizations'))[0]
  const created = await api.post('deals', { data: { name: 'Quokka pilot', organization_id: org.id, value: 5000 } })
  expect(created.ok(), 'POST /api/deals').toBeTruthy()
  const deal = (await created.json()) as Named
  await page.goto('/')
  await box(page).fill('quokka')
  await expect(results(page).getByRole('option', { name: /Quokka pilot/ })).toBeVisible()
  await box(page).blur()
  await expect(results(page)).toBeHidden()

  // A teammate deletes it meanwhile.
  expect((await api.delete(`deals/${deal.id}`)).ok(), 'DELETE /api/deals').toBeTruthy()
  await box(page).click()
  await expect(results(page)).toHaveText("No matches for 'quokka'.")
})
