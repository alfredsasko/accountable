import type { Locator, Page } from '@playwright/test'
import { expect, getJson, test } from './fixtures'

// `content` is a CSS selector for something that only shows once the API has answered.
type Screen = { name: string; path: string; content: string }

const content = (page: Page, screen: Screen): Locator => page.locator(screen.content).first()

async function screens(api: Parameters<typeof getJson>[0]): Promise<Screen[]> {
  const deals = await getJson<{ id: number; stage: string }[]>(api, 'deals')
  const deal = deals.find((d) => d.stage === 'negotiation')!
  const contacts = await getJson<{ id: number }[]>(api, 'contacts')
  const orgs = await getJson<{ id: number; contact_count: number }[]>(api, 'organizations')
  return [
    { name: 'dashboard', path: '/', content: '[data-testid="revenue-won"]' },
    { name: 'pipeline', path: '/pipeline', content: '[data-deal-id]' },
    { name: 'deals', path: '/deals', content: 'tbody tr a' },
    { name: 'deal', path: `/deals/${deal.id}`, content: 'ol[aria-label="Timeline"]' },
    { name: 'contacts', path: '/contacts', content: 'tbody tr a' },
    { name: 'contact', path: `/contacts/${contacts[0].id}`, content: 'ol[aria-label="Timeline"]' },
    { name: 'organizations', path: '/organizations', content: 'tbody tr a' },
    {
      name: 'organization',
      path: `/organizations/${orgs.find((o) => o.contact_count > 0)!.id}`,
      content: 'ul[aria-label="Contacts"]',
    },
  ]
}

// Milliseconds from asking for the screen to its content showing. The browser checks
// on every frame. Waiting with expect() instead would add the gaps in Playwright's
// polling (checks at 0, 20, 70, 170, 270, 770 ms...), so a screen ready at 300 ms
// would count as 770 ms. The time is taken here, because the page's clock is fixed
// at the test date.
async function loadTime(page: Page, screen: Screen): Promise<number> {
  const started = Date.now()
  await page.goto(screen.path)
  await page.waitForFunction(
    (selector) => {
      const el = document.querySelector(selector)
      const box = el?.getBoundingClientRect()
      return !!box && box.width > 0 && box.height > 0 && el!.checkVisibility({ visibilityProperty: true })
    },
    screen.content,
    { polling: 'raf' },
  )
  return Date.now() - started
}

test('every screen shows sample data, fits at 1280 with its top bar and loads within a second', async ({
  page,
  api,
}) => {
  test.setTimeout(120_000)
  const all = await screens(api)
  // A first visit to each warms the servers and the browser up.
  for (const screen of all) {
    await page.goto(screen.path)
    await expect(content(page, screen)).toBeVisible()
  }

  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size)
    for (const screen of all) {
      // The machine can pause a single load for most of a second, so a slow load is
      // timed twice more and the middle time counts. A screen that is really slow
      // is slow every time, and still fails.
      const times = [await loadTime(page, screen)]
      if (times[0] >= 1000) times.push(await loadTime(page, screen), await loadTime(page, screen))
      const middle = [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)]
      expect(middle, `${screen.name} shows its content in ${times.join(', ')} ms`).toBeLessThan(1000)
      await expect(content(page, screen)).toBeVisible()
      await page.waitForLoadState('networkidle')
      await page.screenshot({ path: `test-results/screens/${screen.name}-${size.width}.png`, fullPage: true })
      if (size.width === 1280) {
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(sideways, `${screen.name} has no sideways page scroll at 1280`).toBeLessThanOrEqual(0)
        // The top bar fits: the search box and the user menu both whole, inside the window.
        const search = await page.getByRole('combobox', { name: 'Search' }).boundingBox()
        const account = await page.getByRole('button', { name: /^Account menu for / }).boundingBox()
        expect(search!.width, `${screen.name}: the search box is 400px wide`).toBe(400)
        expect(account!.x + account!.width, `${screen.name}: the user menu is in the window`).toBeLessThanOrEqual(1280)
        expect(search!.x + search!.width, `${screen.name}: search and menu don't overlap`).toBeLessThan(account!.x)
      }
    }
  }
})

test('the dashboard and the pipeline in dark mode', async ({ page, api }) => {
  await page.addInitScript(() => localStorage.setItem('accountable-mode', 'dark'))
  for (const screen of (await screens(api)).filter((s) => ['dashboard', 'pipeline'].includes(s.name))) {
    await page.goto(screen.path)
    await expect(content(page, screen)).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `test-results/screens/${screen.name}-dark-1440.png`, fullPage: true })
  }
})

test('no request leaves this computer, so the fonts are served locally', async ({ page, api }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !['data:', 'blob:'].includes(url.protocol))
      outside.push(request.url())
  })
  for (const screen of await screens(api)) {
    await page.goto(screen.path)
    await expect(content(page, screen)).toBeVisible()
    await page.waitForLoadState('networkidle')
  }
  expect(outside).toEqual([])
  // The dashboard uses all three fonts.
  await page.goto('/')
  await expect(page.getByTestId('revenue-won')).toBeVisible()
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready
    return ['Instrument Sans', 'Instrument Serif', 'JetBrains Mono'].map((f) => document.fonts.check(`16px "${f}"`))
  })
  expect(fonts).toEqual([true, true, true])
})

test('dialogs close with Escape, and the keyboard reaches Save', async ({ page }) => {
  await page.goto('/deals')
  await page.getByRole('button', { name: 'New deal' }).click()
  await expect(page.getByRole('dialog', { name: 'New deal' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await page.goto('/organizations')
  await page.getByRole('button', { name: 'New organization' }).click()
  const dialog = page.getByRole('dialog', { name: 'New organization' })
  // The first field has the focus
  await expect(dialog.getByRole('textbox', { name: 'Name' })).toBeFocused()
  await page.keyboard.type('Keyboard Works Ltd')
  const save = dialog.getByRole('button', { name: 'Save' })
  for (let i = 0; i < 10 && !(await save.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(save).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('link', { name: 'Keyboard Works Ltd' })).toBeVisible()
})

test('with the server unreachable, the banner says so in plain words', async ({ page, consoleErrors }) => {
  consoleErrors.allow(/status of 503/)
  // The sign-in settings were read before the server went away.
  await page.route('**/api/**', (route) =>
    route.request().url().endsWith('/api/config')
      ? route.continue()
      : route.fulfill({
          status: 503,
          headers: { 'x-accountable-unreachable': '1' },
          contentType: 'application/json',
          body: '{}',
        }),
  )
  await page.goto('/')
  await expect(page.getByRole('alert')).toHaveText("Can't reach Accountable. Check your internet connection.")
  // It clears itself once the server answers again.
  await page.unroute('**/api/**')
  await expect(page.getByRole('alert')).toBeHidden({ timeout: 10_000 })
  await expect(page.getByTestId('revenue-won')).toBeVisible()
})

test.describe('signed out', () => {
  test.use({ signedIn: false })

  test('the sign-in screen, beside the other screens', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('form', { name: 'Sign in' })).toBeVisible()
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: 'test-results/screens/sign-in-1440.png', fullPage: true })
  })
})
