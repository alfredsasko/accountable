import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'
import { NOW } from '../playwright.config'
import { startServers } from './servers'

type ConsoleErrors = {
  errors: string[]
  /** For a test that causes an error on purpose, such as a faked failed save */
  allow: (pattern: RegExp) => void
}

type Fixtures = {
  api: APIRequestContext
  resetData: void
  consoleErrors: ConsoleErrors
}

type WorkerFixtures = {
  /** This worker's own servers, and a client for its API */
  servers: { webUrl: string; api: APIRequestContext }
}

export const test = base.extend<Fixtures, WorkerFixtures>({
  servers: [
    async ({ playwright }, use, workerInfo) => {
      const servers = await startServers(workerInfo.parallelIndex)
      const api = await playwright.request.newContext({ baseURL: servers.apiUrl })
      await use({ webUrl: servers.webUrl, api })
      await api.dispose()
      await servers.stop()
    },
    { scope: 'worker', timeout: 120_000 },
  ],

  baseURL: async ({ servers }, use) => {
    await use(servers.webUrl)
  },

  api: async ({ servers }, use) => {
    await use(servers.api)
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

  page: async ({ page }, use) => {
    // The same moment the API server starts at, so dates and greetings match.
    await page.clock.setFixedTime(new Date(NOW))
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
