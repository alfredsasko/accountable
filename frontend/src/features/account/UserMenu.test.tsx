import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeFetch, renderWithApp } from '@/test/render'
import { JANE } from '@/test/session'
import { TEST_SESSION_KEY } from '@/features/auth/testClient'

type Person = { id: string; email: string; name: string }

/** The menu, signed in as the person. The session lives in module state, so the modules load afresh. */
async function signedInAs(person: Person) {
  vi.resetModules()
  fakeFetch((_method, path) =>
    path === '/config'
      ? { status: 200, body: { mode: 'test' } }
      : { status: 200, body: { access_token: 'token', user: person } },
  )
  const { signIn } = await import('@/features/auth/session')
  const { default: UserMenu } = await import('./UserMenu')
  await signIn(person.email, 'test-password')
  renderWithApp(<UserMenu />)
  return screen.getByRole('button', { name: `Account menu for ${person.name || person.email}` })
}

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.mode
})

describe('UserMenu', () => {
  it('shows the initials, and names the person to screen readers and on hover', async () => {
    const button = await signedInAs(JANE)
    expect(button).toHaveTextContent('JP')
    expect(button).toHaveAttribute('title', 'Jane Park')
  })

  it('shows the name and the email', async () => {
    await userEvent.click(await signedInAs(JANE))
    const menu = await screen.findByRole('menu')
    expect(menu).toHaveTextContent('Jane Park')
    expect(menu).toHaveTextContent('jane.park@example.com')
  })

  it('shows the email once when there is no name', async () => {
    const alex = { id: 'u3', email: 'alex.morgan@example.com', name: '' }
    const button = await signedInAs(alex)
    expect(button).toHaveTextContent('AM')
    await userEvent.click(button)
    const menu = await screen.findByRole('menu')
    expect(menu.textContent?.match(/alex\.morgan@example\.com/g)).toHaveLength(1)
  })

  it('choosing a theme applies it and keeps the menu open', async () => {
    await userEvent.click(await signedInAs(JANE))
    expect(await screen.findByRole('menuitemradio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'Dark' }))
    expect(document.documentElement).toHaveAttribute('data-mode', 'dark')
    expect(localStorage.getItem('accountable-mode')).toBe('dark')
    expect(screen.getByRole('menu')).toBeInTheDocument()
    expect(screen.getByRole('menuitemradio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(screen.getByRole('menuitemradio', { name: 'System' }))
    expect(localStorage.getItem('accountable-mode')).toBe('system')
  })

  it('opens with Enter, and Escape closes it and puts the focus back on the button', async () => {
    const button = await signedInAs(JANE)
    button.focus()
    await userEvent.keyboard('{Enter}')
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(button).toHaveFocus()
  })

  it('Sign out signs out', async () => {
    await userEvent.click(await signedInAs(JANE))
    expect(localStorage.getItem(TEST_SESSION_KEY)).not.toBeNull()
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sign out' }))
    await waitFor(() => expect(localStorage.getItem(TEST_SESSION_KEY)).toBeNull())
    expect(screen.queryByRole('button', { name: /Account menu/ })).toBeNull()
  })
})
