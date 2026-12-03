import type { Page } from '@playwright/test'
import { PEOPLE, TEST_PASSWORD, expect, getJson, test } from './fixtures'

// accounts.md: signed out, every address shows the sign-in screen, and the page
// asked for opens after signing in.
test.use({ signedIn: false })

const form = (page: Page) => page.getByRole('form', { name: 'Sign in' })

async function fillIn(page: Page, email: string, password: string) {
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByLabel('Password').fill(password)
}

test('every page shows the sign-in screen, and the API refuses a request with no token', async ({
  page,
  api,
  playwright,
  servers,
}) => {
  const deal = (await getJson<{ id: number }[]>(api, 'deals'))[0]
  const contact = (await getJson<{ id: number }[]>(api, 'contacts'))[0]
  const org = (await getJson<{ id: number }[]>(api, 'organizations'))[0]
  const paths = [
    '/',
    '/pipeline',
    '/deals',
    `/deals/${deal.id}`,
    '/contacts',
    `/contacts/${contact.id}`,
    '/organizations',
    `/organizations/${org.id}`,
  ]
  for (const path of paths) {
    await page.goto(path)
    await expect(form(page), path).toBeVisible()
    await expect(page.getByRole('textbox', { name: 'Email' }), path).toBeFocused()
    await expect(page.getByRole('navigation', { name: 'Main' }), path).toBeHidden()
  }

  const anyone = await playwright.request.newContext({ baseURL: servers.apiUrl })
  for (const path of ['deals', 'organizations', 'dashboard', 'meta']) {
    const response = await anyone.get(path)
    expect(response.status(), path).toBe(401)
    expect(await response.json()).toEqual({ detail: 'Not signed in' })
  }
  await anyone.dispose()
})

test('a wrong password shows its message', async ({ page, consoleErrors }) => {
  consoleErrors.allow(/status of 401/)
  await page.goto('/')
  await fillIn(page, PEOPLE.jane, 'not-the-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toHaveText('Wrong email or password.')
  await expect(form(page)).toBeVisible()
})

test('signing in with the button opens the page that was asked for, and lasts through a reload', async ({
  page,
  api,
}) => {
  const deal = (await getJson<{ id: number; name: string }[]>(api, 'deals'))[0]
  await page.goto(`/deals/${deal.id}`)
  await fillIn(page, PEOPLE.jane, TEST_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: deal.name })).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/deals/${deal.id}`)

  await page.reload()
  await expect(page.getByRole('heading', { name: deal.name })).toBeVisible()
  await expect(form(page)).toBeHidden()
})

test('Enter signs in too', async ({ page }) => {
  await page.goto('/pipeline')
  await fillIn(page, PEOPLE.sam, TEST_PASSWORD)
  await page.getByLabel('Password').press('Enter')
  await expect(page.locator('[data-deal-id]').first()).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/pipeline')
})

test('a token the server refuses leads to the sign-in screen with a message', async ({ page, consoleErrors }) => {
  consoleErrors.allow(/status of 401/)
  await page.addInitScript(() =>
    localStorage.setItem(
      'accountable-test-session',
      JSON.stringify({
        access_token: 'altered.token.value',
        user: { id: 'x', email: 'jane.park@example.com', name: 'Jane Park' },
      }),
    ),
  )
  await page.goto('/deals')
  await expect(page.getByRole('status').filter({ hasText: 'signed out' })).toHaveText(
    "You've been signed out. Sign in again.",
  )
  await expect(form(page)).toBeVisible()
  expect(new URL(page.url()).pathname).toBe('/deals')
})
