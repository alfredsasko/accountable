import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeFetch, renderWithApp } from '@/test/render'
import { JANE, saveTestSession } from '@/test/session'

// The session lives in module state, so each test loads the gate afresh.
async function renderGate(path: string) {
  vi.resetModules()
  const { default: AuthGate } = await import('./AuthGate')
  return renderWithApp(
    <AuthGate>
      <p>The page</p>
    </AuthGate>,
    { path },
  )
}

beforeEach(() => {
  fakeFetch((_method, path) =>
    path === '/config'
      ? { status: 200, body: { mode: 'test' } }
      : { status: 200, body: { access_token: 'jane-token', user: JANE } },
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('AuthGate', () => {
  it.each(['/', '/deals/12', '/contacts?q=acme'])('shows the sign-in screen at %s while signed out', async (path) => {
    await renderGate(path)
    expect(await screen.findByRole('form', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('The page')).toBeNull()
    expect(screen.getByTestId('location')).toHaveTextContent(path)
  })

  it('opens the page that was asked for after signing in', async () => {
    await renderGate('/deals/12')
    await userEvent.type(await screen.findByRole('textbox', { name: 'Email' }), 'jane.park@example.com')
    await userEvent.type(screen.getByLabelText('Password'), 'test-password')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('The page')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/12')
  })

  it('shows the page straight away with a session saved in this browser', async () => {
    saveTestSession()
    await renderGate('/pipeline')
    expect(await screen.findByText('The page')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Sign in' })).toBeNull()
  })
})
