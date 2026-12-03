import type { Locator, Page } from '@playwright/test'
import { PEOPLE, TEST_PASSWORD, expect, getJson, test } from './fixtures'

// accounts.md: the user menu, the theme (Light, Dark or System, remembered in this
// browser) and signing out. The dark colors are design.md's.
const LIGHT_PAGE = 'rgb(240, 244, 245)'
const DARK_PAGE = 'rgb(4, 35, 46)'
const DARK_PANEL = 'rgb(1, 26, 34)'
const MIDNIGHT = 'rgb(7, 59, 76)'
const SEA_MIST = 'rgb(205, 216, 219)'
const QUIET_DARK = 'rgb(58, 85, 96)'

const menuButton = (page: Page) => page.getByRole('button', { name: /^Account menu for / })
const menu = (page: Page) => page.getByRole('menu')
const themeItem = (page: Page, name: 'Light' | 'Dark' | 'System') => page.getByRole('menuitemradio', { name })

/** Starts the test with a theme saved, as if chosen on an earlier visit. */
async function saved(page: Page, theme: 'dark' | 'system') {
  await page.addInitScript((value) => localStorage.setItem('accountable-mode', value), theme)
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

async function openDashboard(page: Page) {
  await page.goto('/')
  await expect(page.getByTestId('revenue-won')).toBeVisible()
}

async function choose(page: Page, theme: 'Light' | 'Dark' | 'System') {
  if (!(await menu(page).isVisible())) await menuButton(page).click()
  await themeItem(page, theme).click()
  // The menu stays open, so the change can be seen.
  await expect(menu(page)).toBeVisible()
  await expect(themeItem(page, theme)).toHaveAttribute('aria-checked', 'true')
}

const pageColor = (page: Page) => page.locator('body')

test('the button shows the initials, and the menu the name and the email', async ({ page }) => {
  await openDashboard(page)
  await expect(menuButton(page)).toHaveAccessibleName('Account menu for Jane Park')
  await expect(menuButton(page)).toHaveText('JP')
  await menuButton(page).click()
  await expect(menu(page)).toContainText('Jane Park')
  await expect(menu(page)).toContainText('jane.park@example.com')
})

test('Light, Dark and System each stay after a reload', async ({ page }) => {
  await openDashboard(page)
  await expect(pageColor(page)).toHaveCSS('background-color', LIGHT_PAGE)

  await choose(page, 'Dark')
  await expect(pageColor(page)).toHaveCSS('background-color', DARK_PAGE)
  expect(await backgroundOf(page.getByTestId('revenue-chart'))).toBe(DARK_PANEL)
  await page.reload()
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  await expect(pageColor(page)).toHaveCSS('background-color', DARK_PAGE)

  await choose(page, 'System')
  // The test browser's device is light.
  await expect(pageColor(page)).toHaveCSS('background-color', LIGHT_PAGE)
  await page.reload()
  await menuButton(page).click()
  await expect(themeItem(page, 'System')).toHaveAttribute('aria-checked', 'true')

  await choose(page, 'Light')
  await page.reload()
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  await expect(pageColor(page)).toHaveCSS('background-color', LIGHT_PAGE)
  await menuButton(page).click()
  await expect(themeItem(page, 'Light')).toHaveAttribute('aria-checked', 'true')
})

test('System follows the device, switched while the page is open, without a reload', async ({ page }) => {
  await openDashboard(page)
  await choose(page, 'System')
  await page.keyboard.press('Escape')
  await page.evaluate(() => ((window as unknown as { loaded: boolean }).loaded = true))

  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(pageColor(page)).toHaveCSS('background-color', DARK_PAGE)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(pageColor(page)).toHaveCSS('background-color', LIGHT_PAGE)
  // Still the same page: it never reloaded.
  expect(await page.evaluate(() => (window as unknown as { loaded?: boolean }).loaded)).toBe(true)
})

test.describe('with the device set to dark', () => {
  test.use({ colorScheme: 'dark' })

  test('the app starts light until System or Dark is chosen', async ({ page }) => {
    await openDashboard(page)
    await expect(pageColor(page)).toHaveCSS('background-color', LIGHT_PAGE)
  })

  test('with System saved, the theme is set before the app runs, so there is no light flash', async ({
    page,
    consoleErrors,
  }) => {
    consoleErrors.allow(/Failed to load resource|ERR_FAILED/)
    await saved(page, 'system')
    // Block every script file, so only index.html's own inline script can run.
    await page.route('**/*', (route) =>
      route.request().resourceType() === 'script' ? route.abort() : route.continue(),
    )
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark')
    // The app itself never started.
    await expect(page.locator('#root')).toBeEmpty()
    // The built app loads its CSS as a stylesheet, so the dark page shows too.
    await expect(pageColor(page)).toHaveCSS('background-color', DARK_PAGE)
  })
})

test('the keyboard: Enter opens, the arrows move, Escape closes and the focus goes back', async ({ page }) => {
  await openDashboard(page)
  await menuButton(page).focus()
  await page.keyboard.press('Enter')
  await expect(menu(page)).toBeVisible()
  await expect(themeItem(page, 'Light')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(themeItem(page, 'Dark')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(pageColor(page)).toHaveCSS('background-color', DARK_PAGE)
  await expect(menu(page)).toBeVisible()
  await expect(themeItem(page, 'Dark')).toBeFocused()
  // Radix moves the focus just after each arrow key, so each move is awaited
  // before the next key, or two quick keys both start from the same item.
  await page.keyboard.press('ArrowDown')
  await expect(themeItem(page, 'System')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('menuitem', { name: 'Sign out' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(menu(page)).toBeHidden()
  await expect(menuButton(page)).toBeFocused()
})

test('the menu is on every section and on record pages', async ({ page, api }) => {
  const deals = await getJson<{ id: number }[]>(api, 'deals')
  const contacts = await getJson<{ id: number }[]>(api, 'contacts')
  const orgs = await getJson<{ id: number }[]>(api, 'organizations')
  for (const path of [
    '/',
    '/pipeline',
    '/deals',
    '/contacts',
    '/organizations',
    `/deals/${deals[0].id}`,
    `/contacts/${contacts[0].id}`,
    `/organizations/${orgs[0].id}`,
  ]) {
    await page.goto(path)
    await expect(menuButton(page), path).toBeVisible()
  }
})

test('signing out shows the sign-in screen, and signing in as Sam Lee never shows Jane Park', async ({ page }) => {
  await openDashboard(page)
  await choose(page, 'Dark')
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  const form = page.getByRole('form', { name: 'Sign in' })
  await expect(form).toBeVisible()
  // No message, and the theme stays.
  await expect(page.getByRole('status')).toHaveCount(0)
  await expect(page.locator('html')).toHaveAttribute('data-mode', 'dark')

  // Watch for Jane Park's name from here on, even for a moment.
  await page.evaluate(() => {
    const watched = window as unknown as { janeSeen: boolean }
    watched.janeSeen = false
    new MutationObserver(() => {
      if (document.body.textContent?.includes('Jane Park')) watched.janeSeen = true
    }).observe(document.body, { childList: true, subtree: true, characterData: true })
  })
  await form.getByRole('textbox', { name: 'Email' }).fill(PEOPLE.sam)
  await form.getByLabel('Password').fill(TEST_PASSWORD)
  await form.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  await expect(menuButton(page)).toHaveAccessibleName('Account menu for Sam Lee')
  await expect(menuButton(page)).toHaveText('SL')
  expect(await page.evaluate(() => (window as unknown as { janeSeen: boolean }).janeSeen)).toBe(false)
})

test('signing out in one tab, then in as Sam Lee, takes the other tab with it', async ({ page, context, api }) => {
  const deal = (await getJson<{ id: number; name: string }[]>(api, 'deals'))[0]
  await openDashboard(page)
  // Another tab of the same browser, where Jane has a deal's edit form open.
  const other = await context.newPage()
  await other.goto(`/deals/${deal.id}`)
  await expect(other.getByRole('heading', { name: deal.name })).toBeVisible()
  await other.getByRole('button', { name: 'Edit' }).click()
  const dialog = other.getByRole('dialog', { name: 'Edit deal' })
  await dialog.getByRole('textbox', { name: 'Name' }).fill('Typed by Jane')

  await menuButton(page).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(other.getByRole('form', { name: 'Sign in' })).toBeVisible()
  await expect(other.getByRole('status').filter({ hasText: 'signed out' })).toHaveText(
    "You've been signed out. Sign in again.",
  )
  await expect(dialog).toBeHidden()

  const form = page.getByRole('form', { name: 'Sign in' })
  await form.getByRole('textbox', { name: 'Email' }).fill(PEOPLE.sam)
  await form.getByLabel('Password').fill(TEST_PASSWORD)
  await form.getByRole('button', { name: 'Sign in' }).click()
  await expect(menuButton(page)).toHaveAccessibleName('Account menu for Sam Lee')
  // The other tab follows, on the page it was on, with no form left open.
  await expect(menuButton(other)).toHaveAccessibleName('Account menu for Sam Lee')
  await expect(other.getByRole('heading', { name: deal.name })).toBeVisible()
  await expect(other.getByRole('dialog')).toHaveCount(0)
  expect((await getJson<{ name: string }>(api, `deals/${deal.id}`)).name).toBe(deal.name)
  await other.close()
})

test.describe('in dark mode', () => {
  test.beforeEach(async ({ page }) => saved(page, 'dark'))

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
