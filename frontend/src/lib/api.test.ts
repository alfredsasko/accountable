import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, isUnreachable, isWorthRetrying, setSessionSource, type RequestSession } from '@/lib/api'

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === null ? null : JSON.stringify(body), { status, headers })),
  )
}

/** Requests are sent for this session, which the test can end. */
function session(token: string | null = 'jane-token') {
  let ended = false
  const current: RequestSession & { end: () => void } = {
    token,
    isCurrent: () => !ended,
    refused: vi.fn(),
    end: () => {
      ended = true
    },
  }
  setSessionSource(async () => current)
  return current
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

afterEach(() => {
  vi.unstubAllGlobals()
  session(null)
})

const sentHeaders = () => new Headers(vi.mocked(fetch).mock.calls[0][1]?.headers)

async function failure(call: Promise<unknown>): Promise<ApiError> {
  try {
    await call
  } catch (error) {
    return error as ApiError
  }
  throw new Error('Expected the call to fail')
}

describe('api', () => {
  it('returns the JSON answer', async () => {
    respond(200, { today: '2026-11-19' })
    await expect(api.get('/meta')).resolves.toEqual({ today: '2026-11-19' })
  })

  it('sends JSON', async () => {
    respond(201, { id: 1 })
    await api.post('/organizations', { name: 'Acme' })
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('/api/organizations')
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe(JSON.stringify({ name: 'Acme' }))
  })

  it('turns a 422 into field errors', async () => {
    respond(422, { errors: { name: 'Name is required.' } })
    const error = await failure(api.post('/organizations', {}))
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(422)
    expect(error.fieldErrors).toEqual({ name: 'Name is required.' })
    expect(isUnreachable(error)).toBe(false)
  })

  it('keeps the message of a 404', async () => {
    respond(404, { detail: 'Deal not found' })
    const error = await failure(api.get('/deals/999'))
    expect(error.message).toBe('Deal not found')
    expect(error.status).toBe(404)
  })

  it('turns a 503 with the header into "unreachable"', async () => {
    respond(503, { detail: 'down' }, { 'x-accountable-unreachable': '1' })
    expect(isUnreachable(await failure(api.get('/meta')))).toBe(true)
  })

  it('does not treat a plain 503 as unreachable', async () => {
    respond(503, { detail: 'busy' })
    expect(isUnreachable(await failure(api.get('/meta')))).toBe(false)
  })

  it('turns a failed fetch into "unreachable"', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    )
    expect(isUnreachable(await failure(api.get('/meta')))).toBe(true)
  })

  it('returns nothing for a 204', async () => {
    respond(204, null)
    await expect(api.delete('/deals/1')).resolves.toBeUndefined()
  })

  it("sends the session's token", async () => {
    session('jane-token')
    respond(200, {})
    await api.get('/meta')
    expect(sentHeaders().get('Authorization')).toBe('Bearer jane-token')
  })

  it('sends no token without a session', async () => {
    session(null)
    respond(200, {})
    await api.get('/meta')
    expect(sentHeaders().has('Authorization')).toBe(false)
  })

  it('tells the session the server refused its token with a 401', async () => {
    const jane = session()
    respond(401, { detail: 'Not signed in' })
    const error = await failure(api.get('/deals'))
    expect(error.status).toBe(401)
    expect(jane.refused).toHaveBeenCalledTimes(1)
    respond(404, { detail: 'Deal not found' })
    await failure(api.get('/deals/9'))
    expect(jane.refused).toHaveBeenCalledTimes(1)
  })

  it("keeps the session when the server can't check the sign-in, and retries", async () => {
    const jane = session()
    respond(503, { detail: "Can't check the sign-in right now. Try again." })
    const error = await failure(api.get('/deals'))
    expect(jane.refused).not.toHaveBeenCalled()
    expect(isWorthRetrying(error)).toBe(true)
  })

  it("sends nothing when the token can't be renewed for now, and fails as worth retrying", async () => {
    setSessionSource(() => Promise.reject(new Error("Can't renew the sign-in right now.")))
    respond(200, {})
    const error = await failure(api.post('/deals', { name: 'Acme renewal' }))
    expect(fetch).not.toHaveBeenCalled()
    expect(error.message).toBe("Can't check the sign-in right now. Try again.")
    expect(isWorthRetrying(error)).toBe(true)
  })

  it('sends nothing for a session that has ended', async () => {
    session().end()
    respond(200, {})
    expect(await settles(api.get('/deals'))).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each([
    [200, { id: 1, name: 'Acme renewal' }],
    [401, { detail: 'Not signed in' }],
    [500, { detail: 'Something went wrong on the server.' }],
  ])('drops a %i answer that arrives after its session ended', async (status, body) => {
    // Nothing it would set off, such as a message naming a deal, may reach the next person.
    const jane = session()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        jane.end()
        return new Response(JSON.stringify(body), { status })
      }),
    )
    expect(await settles(api.post('/deals/1/move', { stage: 'won', index: 0 }))).toBe(false)
  })

  it('drops a failed fetch for a session that has ended', async () => {
    const jane = session()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        jane.end()
        throw new TypeError('Failed to fetch')
      }),
    )
    expect(await settles(api.get('/deals'))).toBe(false)
  })
})
