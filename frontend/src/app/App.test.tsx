import { act, render, screen } from '@testing-library/react'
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
afterEach(() => vi.unstubAllGlobals())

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
