import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Shell from '@/app/Shell'
import { MODE_KEY } from '@/lib/mode'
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

describe('ModeToggle, in the shell', () => {
  it('offers dark mode while light', () => {
    renderWithApp(<Shell />)
    const toggle = screen.getByRole('button', { name: 'Switch to dark mode' })
    expect(toggle).toHaveTextContent('Dark')
  })

  it('switches to dark and back, and remembers each choice', async () => {
    renderWithApp(<Shell />)
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement).toHaveAttribute('data-mode', 'dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
    const toggle = screen.getByRole('button', { name: 'Switch to light mode' })
    expect(toggle).toHaveTextContent('Light')

    await userEvent.click(toggle)
    expect(document.documentElement).not.toHaveAttribute('data-mode')
    expect(localStorage.getItem(MODE_KEY)).toBe('light')
    expect(screen.getByRole('button', { name: 'Switch to dark mode' })).toHaveTextContent('Dark')
  })

  it('shows dark mode when the page already started dark', () => {
    document.documentElement.dataset.mode = 'dark'
    renderWithApp(<Shell />)
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toBeInTheDocument()
  })
})
