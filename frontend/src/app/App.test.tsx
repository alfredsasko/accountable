import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App, { AppRoutes } from '@/app/App'
import { makeQueryClient } from '@/app/queryClient'
import { renderWithApp } from '@/test/render'

beforeEach(() => {
  // No server in these tests: calls never answer.
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise(() => {})),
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

  it('opens on the dashboard, and shows messages', async () => {
    render(<App client={makeQueryClient()} />)
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('aria-current', 'page')
    act(() => {
      toast('Acme renewal deleted.')
    })
    expect(await screen.findByText('Acme renewal deleted.')).toBeInTheDocument()
  })
})

describe('dark mode across the app', () => {
  it.each(['/', '/pipeline', '/deals', '/deals/12', '/contacts', '/contacts/3', '/organizations', '/organizations/5'])(
    'has the toggle in the rail, apart from the page links, on %s',
    (path) => {
      renderWithApp(<AppRoutes />, { path })
      const rail = screen.getByRole('complementary')
      const toggle = within(rail).getByRole('button', { name: 'Switch to dark mode' })
      expect(within(screen.getByRole('navigation', { name: 'Main' })).queryByRole('button')).toBeNull()
      expect(toggle).toBeVisible()
    },
  )

  it('stays dark when moving from the dashboard to the pipeline', async () => {
    renderWithApp(<AppRoutes />)
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    await userEvent.click(screen.getByRole('link', { name: 'Pipeline' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/pipeline')
    expect(document.documentElement).toHaveAttribute('data-mode', 'dark')
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  })

  it('shows messages in the current mode', async () => {
    render(<App client={makeQueryClient()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    act(() => {
      toast('Acme renewal won.')
    })
    const message = await screen.findByText('Acme renewal won.')
    expect(message.closest('[data-sonner-toaster]')).toHaveAttribute('data-sonner-theme', 'dark')

    await userEvent.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    expect(message.closest('[data-sonner-toaster]')).toHaveAttribute('data-sonner-theme', 'light')
  })
})
