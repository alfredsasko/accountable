import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'
import { NOW } from '../playwright.config'
import { startServers } from './servers'

type ConsoleErrors = {
  errors: string[]
  /** For a test that causes an error on purpose, such as a faked failed save */
  allow: (pattern: RegExp) => void
}

/** A session from the test sign-in, as the app keeps it in local storage */
export type TestSession = { access_token: string; user: { id: string; email: string; name: string } }

// The made-up people of the test sign-in (backend/app/testing.py)
export const PEOPLE = {
  jane: 'jane.park@example.com',
  sam: 'sam.lee@example.com',
  alex: 'alex.morgan@example.com',
} as const
export const TEST_PASSWORD = 'test-password'
const SESSION_KEY = 'accountable-test-session'

type Fixtures = {
  /** Start the page signed in as Jane Park. True unless a test says test.use({ signedIn: false }) */
  signedIn: boolean
  api: APIRequestContext
  resetData: void
  consoleErrors: ConsoleErrors
  /** Switches the page to another person's session and reloads it */
  signInAs: (page: Page, person: keyof typeof PEOPLE) => Promise<TestSession>
}

type WorkerFixtures = {
  /** This worker's own servers, Jane Park's session, and a client for the API signed in as her */
  servers: { webUrl: string; apiUrl: string; api: APIRequestContext; session: TestSession }
}

/** Signs in with the test sign-in, through the API. */
async function testSignIn(request: APIRequestContext, email: string): Promise<TestSession> {
  const response = await request.post('test/sign-in', { data: { email, password: TEST_PASSWORD } })
  expect(response.ok(), `POST /api/test/sign-in as ${email}`).toBeTruthy()
  return (await response.json()) as TestSession
}

export const test = base.extend<Fixtures, WorkerFixtures>({
  servers: [
    async ({ playwright }, use, workerInfo) => {
      const servers = await startServers(workerInfo.parallelIndex)
      const anyone = await playwright.request.newContext({ baseURL: servers.apiUrl })
      const session = await testSignIn(anyone, PEOPLE.jane)
      await anyone.dispose()
      const api = await playwright.request.newContext({
        baseURL: servers.apiUrl,
        extraHTTPHeaders: { Authorization: `Bearer ${session.access_token}` },
      })
      await use({ webUrl: servers.webUrl, apiUrl: servers.apiUrl, api, session })
      await api.dispose()
      await servers.stop()
    },
    { scope: 'worker', timeout: 120_000 },
  ],

  baseURL: async ({ servers }, use) => {
    await use(servers.webUrl)
  },

  signedIn: [true, { option: true }],

  api: async ({ servers }, use) => {
    await use(servers.api)
  },

  signInAs: async ({ servers, playwright }, use) => {
    const anyone = await playwright.request.newContext({ baseURL: servers.apiUrl })
    await use(async (page, person) => {
      const session = await testSignIn(anyone, PEOPLE[person])
      await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SESSION_KEY, JSON.stringify(session)])
      await page.reload()
      return session
    })
    await anyone.dispose()
  },

  // Fresh sample data before each test.
  resetData: [
    async ({ api }, use) => {
      const response = await api.post('test/reset')
      expect(response.ok(), 'POST /api/test/reset').toBeTruthy()
      await use()
    },
    { auto: true },
  ],

  consoleErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      const allowed: RegExp[] = []
      page.on('console', (message) => {
        // Warnings count too, such as React's warnings about a component's props.
        if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text())
      })
      page.on('pageerror', (error) => errors.push(String(error)))
      await use({ errors, allow: (pattern) => allowed.push(pattern) })
      expect(
        errors.filter((error) => !allowed.some((pattern) => pattern.test(error))),
        'console errors and warnings',
      ).toEqual([])
    },
    { auto: true },
  ],

  page: async ({ page, signedIn, servers }, use) => {
    // The same moment the API server starts at, so dates and greetings match.
    await page.clock.setFixedTime(new Date(NOW))
    if (signedIn) {
      // Jane Park's session, put in place before the app first loads, as if she had
      // signed in earlier. Only once per tab, so signing out or switching person
      // isn't undone by the next reload.
      await page.addInitScript(
        ([key, value]) => {
          if (sessionStorage.getItem('e2e-signed-in')) return
          sessionStorage.setItem('e2e-signed-in', '1')
          localStorage.setItem(key, value)
        },
        [SESSION_KEY, JSON.stringify(servers.session)],
      )
    }
    await use(page)
  },
})

export { expect }

/** Reads a JSON answer from the API. */
export async function getJson<T = unknown>(api: APIRequestContext, path: string): Promise<T> {
  const response = await api.get(path)
  expect(response.ok(), `GET ${path}`).toBeTruthy()
  return (await response.json()) as T
}

type Point = { x: number; y: number }

/** Drags with the mouse in small steps, so dnd-kit's pointer sensor starts a drag. */
export async function drag(page: Page, from: Point, to: Point) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 10, from.y + 10, { steps: 5 })
  await page.mouse.move(to.x, to.y, { steps: 20 })
  await page.mouse.move(to.x, to.y + 1, { steps: 2 })
  await page.waitForTimeout(100)
  await page.mouse.up()
  // dnd-kit's drop animation
  await page.waitForTimeout(350)
}

/** The middle of an element, or a point a fraction of the way down it. */
export async function pointIn(page: Page, selector: ReturnType<Page['locator']>, down = 0.5): Promise<Point> {
  const box = await selector.boundingBox()
  expect(box, 'element on screen').not.toBeNull()
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height * down }
}
