/** Renders a component with the app's providers and a fresh query client, at a given address. */
import type { ReactNode } from 'react'
import { render } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { vi } from 'vitest'
import { makeQueryClient } from '@/app/queryClient'

/** Shows the current address, so a test can see where a click went. */
function Where() {
  const location = useLocation()
  return <output data-testid="location">{location.pathname + location.search}</output>
}

export function renderWithApp(
  ui: ReactNode,
  { path = '/', data = {} }: { path?: string; data?: Record<string, unknown> } = {},
) {
  const client = makeQueryClient()
  client.setDefaultOptions({ queries: { retry: false, staleTime: Infinity } })
  for (const [key, value] of Object.entries(data)) client.setQueryData(JSON.parse(key), value)
  const wrap = (node: ReactNode) => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="*" element={node} />
        </Routes>
        <Where />
      </MemoryRouter>
    </QueryClientProvider>
  )
  const result = render(wrap(ui))
  return { client, ...result, rerender: (node: ReactNode) => result.rerender(wrap(node)) }
}

/** A fetch that records what's sent and answers each call with the given bodies. */
export function fakeFetch(answer: (method: string, path: string, body: unknown) => { status: number; body?: unknown }) {
  const calls: { method: string; path: string; body: unknown }[] = []
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = url.replace(/^\/api/, '')
    const body = init?.body ? JSON.parse(String(init.body)) : undefined
    calls.push({ method, path, body })
    const { status, body: responseBody } = answer(method, path, body)
    return new Response(responseBody === undefined ? null : JSON.stringify(responseBody), { status })
  })
  vi.stubGlobal('fetch', fetchMock)
  return calls
}
