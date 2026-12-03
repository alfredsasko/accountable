import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeFetch } from '@/test/render'
import { JANE } from '@/test/session'
import { TEST_SESSION_KEY } from './testClient'

const SAM = { id: '00000000-0000-4000-8000-000000000002', email: 'sam.lee@example.com', name: 'Sam Lee' }

// The session lives in module state, so each test loads the modules afresh.
async function load() {
  vi.resetModules()
  const session = await import('./session')
  const { queryClient } = await import('@/app/queryClient')
  const { api } = await import('@/lib/api')
  const { result } = renderHook(() => session.useAuthState())
  return { ...session, queryClient, api, auth: () => result.current }
}

function testServer(signIn: (body: { email: string; password: string }) => { status: number; body?: unknown }) {
  return fakeFetch((_method, path, body) => {
    if (path === '/config') return { status: 200, body: { mode: 'test' } }
    if (path === '/test/sign-in') return signIn(body as { email: string; password: string })
    return { status: 200, body: { ok: true } }
  })
}

/** The token sent with the last API request, or null if it had none. */
function lastToken(): string | null {
  const [, init] = vi.mocked(fetch).mock.calls.at(-1)!
  return new Headers(init?.headers).get('Authorization')?.replace('Bearer ', '') ?? null
}

/** Whether the call has answered, with a result or an error, within a moment. */
async function settles(call: Promise<unknown>): Promise<boolean> {
  const later = new Promise((resolve) => setTimeout(() => resolve('pending'), 50))
  return (
    (await Promise.race([
      call.then(
        () => 'settled',
        () => 'settled',
      ),
      later,
    ])) === 'settled'
  )
}

/** Another tab of this browser saves a session, or removes it (null), and this tab hears. */
function otherTabSaves(session: { access_token: string; user: typeof JANE } | null) {
  if (session) localStorage.setItem(TEST_SESSION_KEY, JSON.stringify(session))
  else localStorage.removeItem(TEST_SESSION_KEY)
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: TEST_SESSION_KEY }))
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
  vi.useRealTimers()
  localStorage.clear()
})

describe('the session, with the test sign-in', () => {
  it('signing in saves the session in this browser and sends its token', async () => {
    const { startSession, signIn, api } = await load()
    await startSession()
    await signIn('jane.park@example.com', 'test-password')
    expect(JSON.parse(localStorage.getItem(TEST_SESSION_KEY)!)).toEqual({ access_token: 'jane-token', user: JANE })
    await api.get('/meta')
    expect(lastToken()).toBe('jane-token')
  })

  it('picks up a saved session', async () => {
    localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: 'saved', user: JANE }))
    const { startSession, api, auth } = await load()
    await startSession()
    expect(auth()).toEqual({ status: 'signedIn', user: JANE })
    await api.get('/meta')
    expect(lastToken()).toBe('saved')
  })

  it('signing out removes it, clears the query cache and sends nothing more', async () => {
    const { startSession, signIn, signOut, queryClient, api } = await load()
    await startSession()
    await signIn('jane.park@example.com', 'test-password')
    queryClient.setQueryData(['deals'], [{ id: 1, name: 'Acme renewal' }])

    await signOut()
    expect(localStorage.getItem(TEST_SESSION_KEY)).toBeNull()
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
    const calls = vi.mocked(fetch).mock.calls.length
    expect(await settles(api.get('/deals'))).toBe(false)
    expect(vi.mocked(fetch).mock.calls.length).toBe(calls)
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
    const { startSession, queryClient, api, auth } = await load()
    await startSession()
    queryClient.setQueryData(['deals'], [])
    // Its own answer is dropped with the session, so it shows no error message.
    expect(await settles(api.get('/deals'))).toBe(false)
    expect(auth()).toEqual({ status: 'signedOut', ended: true })
    expect(localStorage.getItem(TEST_SESSION_KEY)).toBeNull()
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
  })

  it('a late 401 to an earlier session leaves a new sign-in alone', async () => {
    // Two requests went with an expired token. The first refusal signs Jane out, she
    // signs back in, and then the second refusal arrives.
    localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: 'expired', user: JANE }))
    const answers: ((response: Response) => void)[] = []
    const server = fakeFetch((_method, path) =>
      path === '/config'
        ? { status: 200, body: { mode: 'test' } }
        : { status: 200, body: { access_token: 'jane-token', user: JANE } },
    )
    const answerWith = vi.mocked(fetch).getMockImplementation()!
    vi.mocked(fetch).mockImplementation((url, init) =>
      String(url).startsWith('/api/deals')
        ? new Promise((resolve) => answers.push(resolve))
        : answerWith(String(url), init),
    )
    const { startSession, signIn, api, auth } = await load()
    await startSession()
    void api.get('/deals')
    void api.get('/deals/1')
    await vi.waitFor(() => expect(answers).toHaveLength(2))

    answers[0](new Response(JSON.stringify({ detail: 'Not signed in' }), { status: 401 }))
    await vi.waitFor(() => expect(auth()).toEqual({ status: 'signedOut', ended: true }))
    await signIn('jane.park@example.com', 'test-password')
    answers[1](new Response(JSON.stringify({ detail: 'Not signed in' }), { status: 401 }))
    await new Promise((resolve) => setTimeout(resolve, 50))

    expect(auth()).toEqual({ status: 'signedIn', user: JANE })
    expect(JSON.parse(localStorage.getItem(TEST_SESSION_KEY)!).access_token).toBe('jane-token')
    expect(server.filter((call) => call.path === '/test/sign-in')).toHaveLength(1)
  })
})

describe('the session, with other tabs of this browser', () => {
  beforeEach(() => {
    localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: 'jane-token', user: JANE }))
  })

  it('signing out in another tab signs this one out, and clears its data', async () => {
    const { startSession, queryClient, api, auth } = await load()
    await startSession()
    queryClient.setQueryData(['deals'], [{ id: 1, name: 'Acme renewal' }])

    otherTabSaves(null)
    expect(auth()).toEqual({ status: 'signedOut', ended: true })
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
    expect(await settles(api.get('/deals'))).toBe(false)
  })

  it('someone else signing in in another tab moves this one to them, without the last one’s data', async () => {
    const { startSession, queryClient, api, auth } = await load()
    await startSession()
    queryClient.setQueryData(['deals'], [{ id: 1, name: 'Acme renewal' }])

    otherTabSaves(null)
    otherTabSaves({ access_token: 'sam-token', user: SAM })
    expect(auth()).toEqual({ status: 'signedIn', user: SAM })
    expect(queryClient.getQueryData(['deals'])).toBeUndefined()
    await api.get('/meta')
    expect(lastToken()).toBe('sam-token')
  })

  it("a save started as Jane is never sent with Sam's token", async () => {
    // Sam signed in in another tab, and this tab hasn't heard yet.
    const { startSession, api, auth } = await load()
    await startSession()
    localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: 'sam-token', user: SAM }))
    const calls = vi.mocked(fetch).mock.calls.length

    expect(await settles(api.patch('/deals/1', { name: 'Acme renewal' }))).toBe(false)
    expect(vi.mocked(fetch).mock.calls.length).toBe(calls)
    expect(auth()).toEqual({ status: 'signedIn', user: SAM })
  })

  it("an answer to Jane's request is dropped once Sam has signed in", async () => {
    let answer: (response: Response) => void = () => {}
    const { startSession, api } = await load()
    await startSession()
    vi.mocked(fetch).mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    const move = api.post('/deals/1/move', { stage: 'won', index: 0 })
    await vi.waitFor(() => expect(lastToken()).toBe('jane-token'))

    otherTabSaves({ access_token: 'sam-token', user: SAM })
    answer(new Response(JSON.stringify({ deal: { name: 'Acme renewal' } }), { status: 200 }))
    expect(await settles(move)).toBe(false)
  })
})

describe('the session, with Supabase', () => {
  const SUPABASE = 'https://made-up.supabase.example'
  const STORAGE_KEY = 'accountable-session'
  const T0 = new Date('2026-12-03T10:00:00Z')

  function supabaseSession(token: string, expiresAt: Date) {
    return {
      access_token: token,
      refresh_token: `${token}-refresh`,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(expiresAt.getTime() / 1000),
      user: { id: JANE.id, email: JANE.email, aud: 'authenticated', user_metadata: { display_name: JANE.name } },
    }
  }

  /** Moves the fake clock on, a second at a time, until the call answers. Supabase
   *  tries a failed renewal again for up to 30 seconds before it gives up. */
  async function waitFor<T>(call: Promise<T>): Promise<T> {
    let answered = false
    call.then(
      () => (answered = true),
      () => (answered = true),
    )
    while (!answered) await vi.advanceTimersByTimeAsync(1000)
    return call
  }

  it('a renewal that fails for now keeps the session, sends nothing, and recovers', async () => {
    vi.useFakeTimers({ now: T0, toFake: ['Date', 'setTimeout', 'clearTimeout'] })
    localStorage.setItem(STORAGE_KEY, JSON.stringify(supabaseSession('first', new Date(T0.getTime() + 3600_000))))
    let supabaseUp = true
    const sent: string[] = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url === '/api/config') {
          return new Response(JSON.stringify({ mode: 'supabase', url: SUPABASE, publishable_key: 'made-up-key' }))
        }
        if (url.startsWith(SUPABASE)) {
          if (!supabaseUp) throw new TypeError('Failed to fetch')
          const renewed = supabaseSession('renewed', new Date(Date.now() + 3600_000))
          return new Response(JSON.stringify(renewed), { status: 200 })
        }
        sent.push(new Headers(init?.headers).get('Authorization') ?? 'no token')
        return new Response(JSON.stringify({}), { status: 200 })
      }),
    )
    const { startSession, api, auth } = await load()
    await waitFor(startSession())
    await waitFor(api.get('/meta'))
    expect(sent).toEqual(['Bearer first'])

    // The token runs out while Supabase can't be reached.
    vi.setSystemTime(new Date(T0.getTime() + 2 * 3600_000))
    supabaseUp = false
    await expect(waitFor(api.get('/meta'))).rejects.toMatchObject({ status: 503 })
    expect(sent).toEqual(['Bearer first'])
    expect(auth()).toEqual({ status: 'signedIn', user: JANE })
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!).refresh_token).toBe('first-refresh')

    // Supabase is back, after the minute it waits before trying the same renewal again.
    supabaseUp = true
    vi.setSystemTime(Date.now() + 61_000)
    await waitFor(api.get('/meta'))
    expect(sent).toEqual(['Bearer first', 'Bearer renewed'])
    expect(auth()).toEqual({ status: 'signedIn', user: JANE })
  })
})
