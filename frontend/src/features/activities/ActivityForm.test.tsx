import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ActivityForm from '@/features/activities/ActivityForm'
import type { TimelineEntry } from '@/features/activities/types'
import { fakeFetch, renderWithApp } from '@/test/render'

afterEach(() => vi.unstubAllGlobals())

// Logged with seconds, as Log activity saves the moment of saving.
const AT = '2026-11-19T14:35:27Z'
const entry: TimelineEntry = {
  kind: 'activity',
  id: 7,
  at: AT,
  type: 'call',
  description: 'Called them',
  follow_up_date: null,
  follow_up_done: false,
  from_stage: null,
  to_stage: null,
  deal: { id: 5, name: 'Big deal' },
  contact: null,
}

function setup() {
  const calls = fakeFetch(() => ({ status: 200, body: { id: 7 } }))
  renderWithApp(<ActivityForm entry={entry} open onOpenChange={() => {}} />)
  return () => calls.filter((c) => c.method === 'PATCH')
}

describe('ActivityForm', () => {
  it("leaves the time alone when only the description changes, so its seconds stay", async () => {
    const saves = setup()
    const description = screen.getByLabelText(/Description/)
    await userEvent.clear(description)
    await userEvent.type(description, 'Called them back')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saves()).toHaveLength(1))
    expect(saves()[0].body).toMatchObject({ description: 'Called them back' })
    expect(saves()[0].body).not.toHaveProperty('occurred_at')
  })

  it('sends a time that was changed', async () => {
    const saves = setup()
    fireEvent.change(screen.getByLabelText(/When/), { target: { value: '2026-11-18T10:15' } })
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(saves()).toHaveLength(1))
    expect(saves()[0].body).toMatchObject({ occurred_at: new Date('2026-11-18T10:15').toISOString() })
  })
})
