import type { Locator, Page } from '@playwright/test'
import { expect, getJson, test } from './fixtures'

type Screen = { name: string; path: string; content: (page: Page) => Locator }

async function screens(api: Parameters<typeof getJson>[0]): Promise<Screen[]> {
  const deals = await getJson<{ id: number; stage: string }[]>(api, 'deals')
  const deal = deals.find((d) => d.stage === 'negotiation')!
  const contacts = await getJson<{ id: number }[]>(api, 'contacts')
  const orgs = await getJson<{ id: number; contact_count: number }[]>(api, 'organizations')
  return [
    { name: 'dashboard', path: '/', content: (p) => p.getByTestId('revenue-won') },
    { name: 'pipeline', path: '/pipeline', content: (p) => p.locator('[data-deal-id]').first() },
    { name: 'deals', path: '/deals', content: (p) => p.locator('tbody tr a').first() },
    { name: 'deal', path: `/deals/${deal.id}`, content: (p) => p.getByRole('list', { name: 'Timeline' }) },
    { name: 'contacts', path: '/contacts', content: (p) => p.locator('tbody tr a').first() },
    { name: 'contact', path: `/contacts/${contacts[0].id}`, content: (p) => p.getByRole('list', { name: 'Timeline' }) },
    { name: 'organizations', path: '/organizations', content: (p) => p.locator('tbody tr a').first() },
    {
      name: 'organization',
      path: `/organizations/${orgs.find((o) => o.contact_count > 0)!.id}`,
      content: (p) => p.getByRole('list', { name: 'Contacts' }),
    },
  ]
}

test('every screen shows sample data, fits at 1280 and loads within a second', async ({ page, api }) => {
  test.setTimeout(120_000)
  const all = await screens(api)
  // A first visit to each warms Vite up.
  for (const screen of all) {
    await page.goto(screen.path)
    await expect(screen.content(page)).toBeVisible()
  }

  for (const size of [
    { width: 1440, height: 900 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size)
    for (const screen of all) {
      const started = Date.now()
      await page.goto(screen.path)
      await expect(screen.content(page)).toBeVisible()
      const elapsed = Date.now() - started
      expect(elapsed, `${screen.name} shows its content in ${elapsed} ms`).toBeLessThan(1000)
      await page.waitForLoadState('networkidle')
      await page.screenshot({ path: `test-results/screens/${screen.name}-${size.width}.png`, fullPage: true })
      if (size.width === 1280) {
        const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(sideways, `${screen.name} has no sideways page scroll at 1280`).toBeLessThanOrEqual(0)
      }
    }
  }
})

test('no request leaves this computer, so the fonts are served locally', async ({ page, api }) => {
  const outside: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && !['data:', 'blob:'].includes(url.protocol)) outside.push(request.url())
  })
  for (const screen of await screens(api)) {
    await page.goto(screen.path)
    await expect(screen.content(page)).toBeVisible()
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
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 503, headers: { 'x-accountable-unreachable': '1' }, contentType: 'application/json', body: '{}' }),
  )
  await page.goto('/')
  await expect(page.getByRole('alert')).toHaveText(
    "Can't reach Accountable. Check that npm run dev is still running, then refresh.",
  )
  // It clears itself once the server answers again.
  await page.unroute('**/api/**')
  await expect(page.getByRole('alert')).toBeHidden({ timeout: 10_000 })
  await expect(page.getByTestId('revenue-won')).toBeVisible()
})
