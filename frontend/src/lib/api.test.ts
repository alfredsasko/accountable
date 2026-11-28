import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, isUnreachable } from '@/lib/api'

function respond(status: number, body: unknown, headers: Record<string, string> = {}) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === null ? null : JSON.stringify(body), { status, headers })),
  )
}

afterEach(() => vi.unstubAllGlobals())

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
})
