import { act, render, screen, within } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App, { AppRoutes } from '@/app/App'
import { makeQueryClient } from '@/app/queryClient'
import { renderWithApp } from '@/test/render'
import { saveTestSession } from '@/test/session'

beforeEach(() => {
  // Signed in, in test mode. Otherwise no server: calls never answer.
  saveTestSession()
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      url === '/api/config' ? Promise.resolve(new Response(JSON.stringify({ mode: 'test' }))) : new Promise(() => {}),
    ),
  )
})
afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  delete document.documentElement.dataset.mode
})

describe('App', () => {
  it('renders its shell with the five sections in order', () => {
    renderWithApp(<AppRoutes />)
    expect(screen.getByRole('main')).toBeInTheDocument()
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/',
      '/pipeline',
      '/deals',
      '/contacts',
      '/organizations',
    ])
    expect(screen.getByRole('link', { name: 'Organizations' })).toHaveTextContent('Orgs')
  })

  it('marks the current section', () => {
    renderWithApp(<AppRoutes />, { path: '/deals/12' })
    expect(screen.getByRole('link', { name: 'Deals' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current')
  })

  it('opens on the dashboard once signed in, and shows messages', async () => {
    render(<App client={makeQueryClient()} />)
    expect(await screen.findByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    act(() => {
      toast('Acme renewal deleted.')
    })
    expect(await screen.findByText('Acme renewal deleted.')).toBeInTheDocument()
  })
})

describe('the top bar', () => {
  it.each(['/', '/pipeline', '/deals', '/deals/12', '/contacts', '/contacts/3', '/organizations', '/organizations/5'])(
    'is above the page on %s, with the search and the user menu, and the rail has no toggle',
    async (path) => {
      window.history.pushState({}, '', path)
      render(<App client={makeQueryClient()} />)
      const main = await screen.findByRole('main')
      expect(within(main).getByRole('combobox', { name: 'Search' })).toBeInTheDocument()
      expect(within(main).getByRole('button', { name: 'Account menu for Jane Park' })).toHaveTextContent('JP')
      expect(within(screen.getByRole('complementary')).queryByRole('button')).toBeNull()
      expect(window.location.pathname).toBe(path)
      window.history.pushState({}, '', '/')
    },
  )
})

describe('signing out', () => {
  it('takes the messages away with the page', async () => {
    // A fresh session, so signing out here leaves the other tests signed in.
    vi.resetModules()
    const { default: FreshApp } = await import('@/app/App')
    const { signOut } = await import('@/features/auth/session')
    render(<FreshApp />)
    await screen.findByRole('main')
    act(() => {
      toast('Acme renewal won. Its close date is now today.')
    })
    expect(await screen.findByText('Acme renewal won. Its close date is now today.')).toBeInTheDocument()

    await act(() => signOut())
    expect(await screen.findByRole('form', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.queryByText('Acme renewal won. Its close date is now today.')).toBeNull()
  })
})
