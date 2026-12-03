import { act, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import NoServerBanner from '@/app/NoServerBanner'
import { api } from '@/lib/api'
import { renderWithApp } from '@/test/render'

/** Makes a call that can't reach the server, which tells the banner. */
async function loseTheServer() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }),
  )
  await act(async () => {
    await api.get('/deals').catch(() => {})
  })
}

const banner = () => screen.queryByRole('alert')

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('NoServerBanner', () => {
  it('stays hidden until a call fails', () => {
    renderWithApp(<NoServerBanner />)
    expect(banner()).not.toBeInTheDocument()
  })

  it("shows when a call can't reach the server, and keeps checking until it's back", async () => {
    renderWithApp(<NoServerBanner />)
    await loseTheServer()
    expect(banner()).toHaveTextContent("Can't reach Accountable.")

    // Still down at the first check
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(banner()).toBeInTheDocument()

    // The server answers, but with an error
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 500 })),
    )
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(banner()).toBeInTheDocument()

    // Back up
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ today: '2026-11-19' }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(fetchMock).toHaveBeenCalledWith('/api/health')
    expect(banner()).not.toBeInTheDocument()
  })

  it('stops checking once it has gone', async () => {
    const { unmount } = renderWithApp(<NoServerBanner />)
    await loseTheServer()
    unmount()
    const fetchMock = vi.fn(async () => new Response(null, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await vi.advanceTimersByTimeAsync(15000)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
