import { screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import History from '@/features/history/History'
import type { HistoryEntry } from '@/features/history/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const SAM = { id: 'u2', name: 'Sam Lee' }
const JANE = { id: 'u1', name: 'Jane Park' }
const ENTRIES: HistoryEntry[] = [
  { action: 'changed', at: '2026-11-19T13:30:00Z', by: SAM, fields: ['stage', 'probability'] },
  { action: 'changed', at: '2026-11-18T09:05:00Z', by: JANE, fields: ['value'] },
  { action: 'added', at: '2026-11-02T10:00:00Z', by: JANE, fields: [] },
]

function setup(answer: { status: number; body?: unknown }) {
  const calls = fakeFetch(() => answer)
  renderWithApp(<History kind="deal" id={5} />)
  return calls
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('History', () => {
  it("lists the record's changes, newest first, with when and who, then who added it", async () => {
    const calls = setup({ status: 200, body: ENTRIES })
    const list = await screen.findByRole('list', { name: 'History' })
    const items = within(list).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/^Changed stage and probability\S* \d\d:\d\d · Sam Lee$/),
      expect.stringMatching(/^Changed value\S* \d\d:\d\d · Jane Park$/),
      expect.stringMatching(/^Added\S* \d\d:\d\d · Jane Park$/),
    ])
    expect(screen.getByText('2 changes')).toBeInTheDocument()
    expect(calls.map((c) => c.path)).toEqual(['/deals/5/history'])
  })

  it('shows the email for someone with no display name, as the API sends it', async () => {
    setup({ status: 200, body: [{ ...ENTRIES[2], by: { id: 'u3', name: 'alex.morgan@example.com' } }] })
    expect(await screen.findByText(/alex\.morgan@example\.com/)).toBeInTheDocument()
    expect(screen.getByText('No changes')).toBeInTheDocument()
  })

  it('shows a skeleton while loading', () => {
    fakeFetch(() => ({ status: 200, body: ENTRIES }))
    renderWithApp(<History kind="organization" id={3} />)
    expect(screen.getByRole('status', { name: 'Loading the history' })).toBeInTheDocument()
  })

  it("says so when it can't load", async () => {
    setup({ status: 500, body: { detail: 'Something went wrong on the server.' } })
    expect(await screen.findByText("Couldn't load the history.")).toBeInTheDocument()
  })
})
