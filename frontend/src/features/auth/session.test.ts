import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeFetch } from '@/test/render'
import { JANE } from '@/test/session'
import { TEST_SESSION_KEY } from './testClient'

// The session lives in module state, so each test loads the modules afresh.
async function load() {
  vi.resetModules()
  const session = await import('./session')
  const { queryClient } = await import('@/app/queryClient')
  const { api } = await import('@/lib/api')
  return { ...session, queryClient, api }
}

function testServer(signIn: (body: { email: string; password: string }) => { status: number; body?: unknown }) {
  return fakeFetch((_method, path, body) => {
    if (path === '/config') return { status: 200, body: { mode: 'test' } }
    if (path === '/test/sign-in') return signIn(body as { email: string; password: string })
    return { status: 200, body: { ok: true } }
  })
}

beforeEach(() => {
  testServer(({ password }) =>
    password === 'test-password'
      ? { status: 200, body: { access_token: 'jane-token', user: JANE } }
      : { status: 401, body: { detail: 'Wrong email or password.' } },
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the session, with the test sign-in', () => {
  it('signing in saves the session in this browser and sends its token', async () => {
    const { startSession, signIn, getAccessToken, api } = await load()
    await startSession()
    expect(await getAccessToken()).toBeNull()

    await signIn('jane.park@example.com', 'test-password')
    expect(JSON.parse(localStorage.getItem(TEST_SESSION_KEY)!)).toEqual({ access_token: 'jane-token', user: JANE })
    expect(await getAccessToken()).toBe('jane-token')
    await api.get('/meta')
    const [, init] = vi.mocked(fetch).mock.calls.at(-1)!
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer jane-token')
  })

  it('picks up a saved session', async () => {
    localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: 'saved', user: JANE }))
    const { startSession, getAccessToken } = await load()
    await startSession()
    expect(await getAccessToken()).toBe('saved')
  })

  it('signing out removes it and clears the query cache', async () => {
    const { startSession, signIn, signOut, getAccessToken, queryClient } = await load()
    await startSession()
    await signIn('jane.park@example.com', 'test-password')
    queryClient.setQueryData(['deals'], [{ id: 1, name: 'Acme renewal' }])

    await signOut()
    expect(localStorage.getItem(TEST_SESSION_KEY)).toBeNull()
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
    expect(await getAccessToken()).toBeNull()
  })

  it('a wrong password fails with its reason and saves nothing', async () => {
    const { startSession, signIn } = await load()
    await startSession()
    await expect(signIn('jane.park@example.com', 'nope')).rejects.toMatchObject({ reason: 'wrong' })
    expect(localStorage.getItem(TEST_SESSION_KEY)).toBeNull()
  })

  it('with no server, signing in fails as unreachable', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    const { startSession, signIn } = await load()
    await startSession()
    await expect(signIn('jane.park@example.com', 'test-password')).rejects.toMatchObject({ reason: 'unreachable' })
  })

  it('a 401 from the server ends the session and clears the cache', async () => {
    localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: 'expired', user: JANE }))
    fakeFetch((_method, path) =>
      path === '/config' ? { status: 200, body: { mode: 'test' } } : { status: 401, body: { detail: 'Not signed in' } },
    )
    const { startSession, getAccessToken, queryClient, api } = await load()
    await startSession()
    queryClient.setQueryData(['deals'], [])
    await expect(api.get('/deals')).rejects.toMatchObject({ status: 401 })
    await vi.waitFor(() => expect(localStorage.getItem(TEST_SESSION_KEY)).toBeNull())
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
    expect(await getAccessToken()).toBeNull()
  })
})
