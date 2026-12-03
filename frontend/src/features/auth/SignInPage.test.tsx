import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeFetch } from '@/test/render'
import { JANE } from '@/test/session'
import SignInPage from './SignInPage'

/** A test-mode server whose sign-in answers as given. */
function server(signIn: () => Promise<Response> | Response) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => (url === '/api/config' ? new Response(JSON.stringify({ mode: 'test' })) : signIn())),
  )
}

const email = () => screen.getByRole('textbox', { name: 'Email' })
const password = () => screen.getByLabelText('Password')
const button = () => screen.getByRole('button', { name: /Sign/ })

async function fillIn(pass = 'test-password') {
  await userEvent.type(email(), 'jane.park@example.com')
  await userEvent.type(password(), pass)
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('SignInPage', () => {
  it('starts in the email field, with Sign in disabled until both fields are filled', async () => {
    render(<SignInPage />)
    expect(screen.getByRole('heading', { name: 'Accountable' })).toBeInTheDocument()
    expect(screen.getByText('Sales, kept in one place.')).toBeInTheDocument()
    expect(screen.getByText('No account? Ask a teammate to add you.')).toBeInTheDocument()
    expect(email()).toHaveFocus()
    expect(button()).toBeDisabled()
    await userEvent.type(email(), 'jane.park@example.com')
    expect(button()).toBeDisabled()
    await userEvent.type(password(), 'x')
    expect(button()).toBeEnabled()
  })

  it('reads "Signing in…" while it works', async () => {
    server(() => new Promise(() => {}))
    render(<SignInPage />)
    await fillIn()
    await userEvent.click(button())
    expect(await screen.findByRole('button', { name: 'Signing in…' })).toBeDisabled()
  })

  it('says when the email or password is wrong, and can try again', async () => {
    server(() => new Response(JSON.stringify({ detail: 'Wrong email or password.' }), { status: 401 }))
    render(<SignInPage />)
    await fillIn('nope')
    await userEvent.click(button())
    expect(await screen.findByRole('alert')).toHaveTextContent('Wrong email or password.')
    expect(button()).toHaveTextContent('Sign in')
    expect(button()).toBeEnabled()
  })

  it("says when the sign-in service can't be reached", async () => {
    server(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<SignInPage />)
    await fillIn()
    await userEvent.click(button())
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Can't reach the sign-in service. Check your internet connection and try again.",
    )
  })

  it('says when the last session ended on its own', () => {
    render(<SignInPage ended />)
    expect(screen.getByRole('status')).toHaveTextContent("You've been signed out. Sign in again.")
  })

  it('signs in with Enter', async () => {
    const calls = fakeFetch((_method, path) =>
      path === '/config'
        ? { status: 200, body: { mode: 'test' } }
        : { status: 200, body: { access_token: 'jane-token', user: JANE } },
    )
    render(<SignInPage />)
    await userEvent.type(email(), 'jane.park@example.com')
    await userEvent.type(password(), 'test-password{Enter}')
    await vi.waitFor(() => expect(calls.map((c) => c.path)).toContain('/test/sign-in'))
    expect(calls.find((c) => c.path === '/test/sign-in')?.body).toEqual({
      email: 'jane.park@example.com',
      password: 'test-password',
    })
  })
})
