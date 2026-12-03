import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import StageBar from '@/features/deals/StageBar'
import type { Deal, Effects } from '@/features/deals/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const DEAL: Deal = {
  id: 5,
  name: 'Acme renewal',
  organization: { id: 1, name: 'Acme' },
  main_contact: { id: 10, name: 'Jane Park' },
  stage: 'qualified',
  value: 12_500,
  probability: 25,
  close_date: null,
  position: 0,
  expected_revenue: 3_125,
  days_late: null,
  set_by_hand: false,
  created_at: '2026-11-01T10:00:00Z',
  created_by: null,
  updated_at: '2026-11-01T10:00:00Z',
  updated_by: null,
}

afterEach(() => {
  vi.unstubAllGlobals()
  toast.mockClear()
})

/** A server whose move answers with the deal at its new stage, and the given effects. */
function setup(
  deal: Deal = DEAL,
  effects: Effects = { close_date_set: false, contact_now_customer: null },
  status = 200,
) {
  const calls = fakeFetch((method, _path, body) => {
    if (method !== 'POST') return { status: 200, body: [] }
    if (status !== 200) return { status, body: { detail: 'Something went wrong.' } }
    const stage = (body as { stage: Deal['stage'] }).stage
    const closeDate = effects.close_date_set ? '2026-11-19' : deal.close_date
    return { status, body: { deal: { ...deal, stage, close_date: closeDate }, effects } }
  })
  renderWithApp(<StageBar deal={deal} />)
  return { moves: () => calls.filter((c) => c.method === 'POST') }
}

const step = (name: string) => within(screen.getByRole('list', { name: 'Stage' })).getByRole('button', { name })

describe('StageBar', () => {
  it('shows the six stages with the current one marked', () => {
    setup()
    const steps = within(screen.getByRole('list', { name: 'Stage' })).getAllByRole('button')
    expect(steps.map((s) => s.textContent)).toEqual(['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost'])
    expect(step('Qualified')).toHaveAttribute('aria-current', 'step')
    expect(step('New')).not.toHaveAttribute('aria-current')
  })

  it('moves the deal to a clicked stage and says so', async () => {
    const { moves } = setup()
    await userEvent.click(step('Negotiation'))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Acme renewal moved to Negotiation.'))
    expect(moves()).toEqual([{ method: 'POST', path: '/deals/5/move', body: { stage: 'negotiation', index: 0 } }])
  })

  it('does nothing when the current stage is clicked', async () => {
    const { moves } = setup()
    await userEvent.click(step('Qualified'))
    expect(moves()).toHaveLength(0)
  })

  it('marks a deal won, with what that changed', async () => {
    setup(DEAL, { close_date_set: true, contact_now_customer: { id: 10, name: 'Jane Park' } })
    await userEvent.click(screen.getByRole('button', { name: 'Mark won' }))
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        'Acme renewal won. Close date set to 2026-11-19. Jane Park is now a customer.',
      ),
    )
  })

  it('marks a deal lost', async () => {
    const { moves } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Mark lost' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Acme renewal lost.'))
    expect(moves()[0].body).toEqual({ stage: 'lost', index: 0 })
  })

  it("can't mark a won deal won again, or a lost deal lost", () => {
    setup({ ...DEAL, stage: 'won' })
    expect(screen.getByRole('button', { name: 'Mark won' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Mark lost' })).toBeEnabled()
    expect(step('Won')).toHaveAttribute('aria-current', 'step')
  })

  it('says when a move fails', async () => {
    setup({ ...DEAL, stage: 'lost' }, undefined, 500)
    expect(screen.getByRole('button', { name: 'Mark lost' })).toBeDisabled()
    await userEvent.click(step('Proposal'))
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't move Acme renewal. Try again."))
  })
})
