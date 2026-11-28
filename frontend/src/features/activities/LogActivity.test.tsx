import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import LogActivity from '@/features/activities/LogActivity'
import { fakeFetch, renderWithApp } from '@/test/render'

// Only the date is faked, so typing and clicking still run on real timers.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-19T09:00:00'))
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  const calls = fakeFetch((method) => (method === 'GET' ? { status: 200, body: {} } : { status: 201, body: { id: 1 } }))
  renderWithApp(<LogActivity dealId={5} />)
  const saves = () => calls.filter((c) => c.method === 'POST')
  return { saves }
}

const when = () => screen.getByLabelText('When') as HTMLInputElement

describe('LogActivity', () => {
  it('saves the time of saving when "When" was left alone', async () => {
    const { saves } = setup()
    expect(when()).toHaveValue('2026-11-19T09:00')
    // The page stays open for two hours before anything is logged.
    vi.setSystemTime(new Date('2026-11-19T11:00:00'))
    await userEvent.type(screen.getByLabelText('Description'), 'Called them')
    expect(when()).toHaveValue('2026-11-19T11:00')
    vi.setSystemTime(new Date('2026-11-19T11:05:00'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saves()).toHaveLength(1))
    expect(saves()[0].body).toMatchObject({
      description: 'Called them',
      deal_id: 5,
      occurred_at: new Date('2026-11-19T11:05:00').toISOString(),
    })
  })

  it('keeps a time set by hand', async () => {
    const { saves } = setup()
    fireEvent.change(when(), { target: { value: '2026-11-18T16:30' } })
    vi.setSystemTime(new Date('2026-11-19T11:00:00'))
    await userEvent.type(screen.getByLabelText('Description'), 'Sent the quote')
    expect(when()).toHaveValue('2026-11-18T16:30')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saves()).toHaveLength(1))
    expect(saves()[0].body).toMatchObject({ occurred_at: new Date('2026-11-18T16:30').toISOString() })
  })

  it('keeps a time set by hand back to the time the box opened', async () => {
    const { saves } = setup()
    vi.setSystemTime(new Date('2026-11-19T09:40:00'))
    await userEvent.type(screen.getByLabelText('Description'), 'Called them at nine')
    expect(when()).toHaveValue('2026-11-19T09:40')
    // The call was at 09:00, the time the box first showed.
    fireEvent.change(when(), { target: { value: '2026-11-19T09:00' } })
    vi.setSystemTime(new Date('2026-11-19T09:42:00'))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saves()).toHaveLength(1))
    expect(saves()[0].body).toMatchObject({ occurred_at: new Date('2026-11-19T09:00').toISOString() })
  })
})
