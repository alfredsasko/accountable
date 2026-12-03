import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, isUnreachable, isWorthRetrying, onSignedOut, setAccessTokenSource } from '@/lib/api'

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === null ? null : JSON.stringify(body), { status, headers })),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
  setAccessTokenSource(async () => null)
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
    setAccessTokenSource(async () => 'jane-token')
    respond(200, {})
    await api.get('/meta')
    expect(sentHeaders().get('Authorization')).toBe('Bearer jane-token')
  })

  it('sends no token without a session', async () => {
    respond(200, {})
    await api.get('/meta')
    expect(sentHeaders().has('Authorization')).toBe(false)
  })

  it('tells the signed-out listener about a 401', async () => {
    const listener = vi.fn()
    const stop = onSignedOut(listener)
    respond(401, { detail: 'Not signed in' })
    const error = await failure(api.get('/deals'))
    expect(error.status).toBe(401)
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    respond(404, { detail: 'Deal not found' })
    await failure(api.get('/deals/9'))
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it("keeps the session when the server can't check the sign-in, and retries", async () => {
    const listener = vi.fn()
    const stop = onSignedOut(listener)
    respond(503, { detail: "Can't check the sign-in right now. Try again." })
    const error = await failure(api.get('/deals'))
    stop()
    expect(listener).not.toHaveBeenCalled()
    expect(isWorthRetrying(error)).toBe(true)
  })
})
