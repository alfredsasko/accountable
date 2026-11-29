import type { Locator, Page } from '@playwright/test'
import { BUILT } from '../playwright.config'
import { expect, getJson, test } from './fixtures'

// Spec 1.1, 2.1 and 2.2: light by default, a toggle in the rail, remembered in this browser.
const LIGHT_PAGE = 'rgb(240, 244, 245)'
const DARK_PAGE = 'rgb(4, 35, 46)'
const DARK_PANEL = 'rgb(1, 26, 34)'
const MIDNIGHT = 'rgb(7, 59, 76)'
const SEA_MIST = 'rgb(205, 216, 219)'
const QUIET_DARK = 'rgb(58, 85, 96)'

const toDark = (page: Page) => page.getByRole('button', { name: 'Switch to dark mode' })
const toLight = (page: Page) => page.getByRole('button', { name: 'Switch to light mode' })

/** Starts the test with dark mode saved, as if chosen on an earlier visit. */
async function savedDark(page: Page) {
  await page.addInitScript(() => localStorage.setItem('accountable-mode', 'dark'))
}

/** The color behind an element: its own, or the nearest ancestor's that isn't transparent. */
async function backgroundOf(locator: Locator): Promise<string> {
  return locator.evaluate((el) => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const color = getComputedStyle(node).backgroundColor
      if (color !== 'rgba(0, 0, 0, 0)') return color
    }
    return ''
  })
}

test.describe('with the device set to dark', () => {
  test.use({ colorScheme: 'dark' })

  test('the app still starts light, because only its own toggle decides', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByTestId('revenue-won')).toBeVisible()
    await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE)
    await expect(toDark(page)).toHaveText('Dark')
  })
})

test('the toggle switches to dark and back, and each choice survives a reload', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE)

  await toDark(page).click()
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
  expect(await backgroundOf(page.getByTestId('revenue-chart'))).toBe(DARK_PANEL)
  await expect(toLight(page)).toHaveText('Light')

  await page.reload()
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
  await expect(toLight(page)).toBeVisible()

  await toLight(page).click()
  await page.reload()
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  await expect(page.locator('body')).toHaveCSS('background-color', LIGHT_PAGE)
  await expect(toDark(page)).toBeVisible()
})

test('the saved mode is set before the app runs, so there is no light flash', async ({ page, consoleErrors }) => {
  consoleErrors.allow(/Failed to load resource|ERR_FAILED/)
  await savedDark(page)
  // Block every script file, so only index.html's own inline script can run.
  await page.route('**/*', (route) => (route.request().resourceType() === 'script' ? route.abort() : route.continue()))
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark')
  // The app itself never started.
  await expect(page.locator('#root')).toBeEmpty()
  // The built app loads its CSS as a stylesheet, so the dark page shows too. The
  // dev server sends the CSS through the blocked scripts, so it can't show there.
  if (BUILT) await expect(page.locator('body')).toHaveCSS('background-color', DARK_PAGE)
})

test('the toggle is on every section and on record pages', async ({ page, api }) => {
  const deals = await getJson<{ id: number }[]>(api, 'deals')
  const contacts = await getJson<{ id: number }[]>(api, 'contacts')
  const orgs = await getJson<{ id: number }[]>(api, 'organizations')
  const paths = [
    '/',
    '/pipeline',
    '/deals',
    '/contacts',
    '/organizations',
    `/deals/${deals[0].id}`,
    `/contacts/${contacts[0].id}`,
    `/organizations/${orgs[0].id}`,
  ]
  for (const path of paths) {
    await page.goto(path)
    await expect(
      page.getByRole('complementary').getByRole('button', { name: 'Switch to dark mode' }),
      path,
    ).toBeVisible()
  }
})

test.describe('in dark mode', () => {
  test.beforeEach(async ({ page }) => savedDark(page))

  test('the rail stays Midnight, and Won and Lost stay distinct on the pipeline', async ({ page }) => {
    await page.goto('/pipeline')
    await expect(page.locator('[data-deal-id]').first()).toBeVisible()
    await expect(page.getByRole('complementary')).toHaveCSS('background-color', MIDNIGHT)
    const won = page.locator('[data-stage="won"]').getByText('Won', { exact: true })
    await expect(won).toHaveCSS('background-color', SEA_MIST)
    await expect(won).toHaveCSS('color', MIDNIGHT)
    const lost = page.locator('[data-stage="lost"]').getByText('Lost', { exact: true })
    await expect(lost).toHaveCSS('background-color', QUIET_DARK)
    await expect(lost).toHaveCSS('color', SEA_MIST)
  })

  test('the Lead status pill is the dark grey with Sea Mist text', async ({ page }) => {
    await page.goto('/contacts')
    const lead = page.getByRole('table').getByText('Lead', { exact: true }).first()
    await expect(lead).toHaveCSS('background-color', QUIET_DARK)
    await expect(lead).toHaveCSS('color', SEA_MIST)
  })

  test('the Deals won bars are Sea Mist', async ({ page }) => {
    await page.goto('/')
    const bar = page.getByTestId('deals-chart').locator('.recharts-bar-rectangle path').first()
    await expect(bar).toBeVisible()
    await expect(bar).toHaveCSS('fill', SEA_MIST)
  })

  test('dialogs use the dark panel color', async ({ page }) => {
    await page.goto('/deals')
    await page.getByRole('button', { name: 'New deal' }).click()
    const dialog = page.getByRole('dialog', { name: 'New deal' })
    await expect(dialog).toBeVisible()
    expect(await backgroundOf(dialog)).toBe(DARK_PANEL)
  })

  test('messages are dark', async ({ page, api }) => {
    const deal = (await getJson<{ id: number; stage: string; name: string }[]>(api, 'deals')).find(
      (d) => d.stage === 'negotiation',
    )!
    await page.goto(`/deals/${deal.id}`)
    await page.getByRole('button', { name: 'Mark won' }).click()
    const message = page.locator('[data-sonner-toast]')
    await expect(message).toContainText(`${deal.name} won.`)
    await expect(message).toHaveCSS('background-color', DARK_PANEL)
  })
})
