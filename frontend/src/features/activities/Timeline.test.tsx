import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Timeline from '@/features/activities/Timeline'
import type { TimelineEntry } from '@/features/activities/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockReset()
})

const CALL: TimelineEntry = {
  kind: 'activity',
  id: 7,
  at: '2026-11-18T14:35:00',
  type: 'call',
  description: 'Called about the quote',
  follow_up_date: '2026-11-25',
  follow_up_done: false,
  from_stage: null,
  to_stage: null,
  deal: { id: 5, name: 'Big deal' },
  contact: null,
}

const NOTE: TimelineEntry = {
  ...CALL,
  id: 8,
  type: 'note',
  description: 'Prefers email',
  follow_up_date: null,
  follow_up_done: null,
  deal: null,
}

const MOVE: TimelineEntry = {
  kind: 'stage_change',
  id: 7,
  at: '2026-11-17T09:00:00',
  type: null,
  description: null,
  follow_up_date: null,
  follow_up_done: null,
  from_stage: 'new',
  to_stage: 'qualified',
  deal: { id: 5, name: 'Big deal' },
  contact: null,
}

function setup(entries: TimelineEntry[] | undefined, { showDeal = false, status = 200 } = {}) {
  const calls = fakeFetch((method) => (method === 'GET' ? { status: 200, body: [] } : { status, body: {} }))
  renderWithApp(<Timeline entries={entries} showDeal={showDeal} />)
  return { calls }
}

async function openMenu(description: string) {
  await userEvent.click(screen.getByRole('button', { name: `Actions for ${description}` }))
  return screen.findByRole('menu')
}

describe('Timeline', () => {
  it('shows a placeholder while it loads', () => {
    setup(undefined)
    expect(screen.getByRole('status', { name: 'Loading the timeline' })).toBeInTheDocument()
  })

  it('invites the first entry when there are none', () => {
    setup([])
    expect(screen.getByText('No activity yet. Log the first one above.')).toBeInTheDocument()
  })

  it('shows activities and stage changes, newest first, with their times', () => {
    setup([CALL, NOTE, MOVE])
    const items = within(screen.getByRole('list', { name: 'Timeline' })).getAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(items[0]).toHaveTextContent('Called about the quote')
    expect(items[0]).toHaveTextContent('2026-11-18 14:35')
    expect(items[1]).toHaveTextContent('Prefers email')
    expect(items[2]).toHaveTextContent('Moved from New to Qualified')
    // Stage changes can't be edited or deleted.
    expect(within(items[2]).queryByRole('button')).not.toBeInTheDocument()
    // A deal's own timeline doesn't repeat the deal's name.
    expect(screen.queryByRole('link', { name: 'Big deal' })).not.toBeInTheDocument()
  })

  it("names the deal on a contact's timeline", () => {
    setup([CALL, NOTE], { showDeal: true })
    expect(screen.getByRole('link', { name: 'Big deal' })).toHaveAttribute('href', '/deals/5')
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('ticks a follow-up done and saves it', async () => {
    const { calls } = setup([CALL])
    const box = screen.getByRole('checkbox', { name: /Follow up 2026-11-25/ })
    expect(box).not.toBeChecked()
    await userEvent.click(box)
    expect(box).toBeChecked()
    expect(screen.getByText(/, done/)).toBeInTheDocument()
    await waitFor(() =>
      expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({
        path: '/activities/7',
        body: { follow_up_done: true },
      }),
    )
  })

  it('unticks the follow-up again when the save fails', async () => {
    setup([CALL], { status: 500 })
    const box = screen.getByRole('checkbox', { name: /Follow up/ })
    await userEvent.click(box)
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't save. Try again."))
    expect(box).not.toBeChecked()
  })

  it('opens the edit form from the actions menu', async () => {
    setup([CALL])
    const menu = await openMenu('Called about the quote')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Edit' }))
    const dialog = await screen.findByRole('dialog', { name: 'Edit activity' })
    expect(within(dialog).getByRole('textbox', { name: /Description/ })).toHaveValue('Called about the quote')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('asks before deleting an activity, then deletes it', async () => {
    const { calls } = setup([CALL])
    let menu = await openMenu('Called about the quote')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }))
    let dialog = await screen.findByRole('dialog', { name: 'Delete activity' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)

    menu = await openMenu('Called about the quote')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }))
    dialog = await screen.findByRole('dialog', { name: 'Delete activity' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete activity' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'DELETE')?.path).toBe('/activities/7')
    expect(toast).toHaveBeenCalledWith('Activity deleted.')
  })

  it('keeps the activity and says so when a delete fails', async () => {
    setup([NOTE], { status: 500 })
    const menu = await openMenu('Prefers email')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete activity' })
    await userEvent.click(within(dialog).getByRole('button', { name: 'Delete activity' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't delete. Try again."))
    expect(screen.getByRole('dialog', { name: 'Delete activity' })).toBeInTheDocument()
  })
})

describe('who added each activity and made each stage change', () => {
  it('shows the person after the date and time', () => {
    setup([
      { ...CALL, created_by: { id: 'u2', name: 'Sam Lee' } },
      NOTE,
      { ...MOVE, created_by: { id: 'u1', name: 'Jane Park' } },
    ])
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('2026-11-18 14:35 · Sam Lee')
    expect(items[1]).toHaveTextContent('· Sample data')
    expect(items[2]).toHaveTextContent('Moved from New to Qualified')
    expect(items[2]).toHaveTextContent('2026-11-17 09:00 · Jane Park')
  })

  it('names no one on a stage change made before people were recorded', () => {
    setup([MOVE])
    const item = screen.getByRole('listitem')
    expect(item).not.toHaveTextContent('·')
    expect(item).not.toHaveTextContent('Sample data')
  })
})
