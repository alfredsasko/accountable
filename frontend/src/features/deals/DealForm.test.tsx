import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DealForm from '@/features/deals/DealForm'
import type { Deal } from '@/features/deals/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const DATA = {
  '["meta"]': { today: '2026-11-19', now: '2026-11-19T13:30:00Z', quarter_start: '2026-10-01', stages: [] },
  '["organizations"]': [
    { id: 1, name: 'Acme' },
    { id: 2, name: 'Globex' },
  ],
  '["contacts"]': [
    { id: 11, name: 'Adam Globex', organization: { id: 2, name: 'Globex' } },
    { id: 12, name: 'Ben Nobody', organization: null },
    { id: 10, name: 'Zoe Acme', organization: { id: 1, name: 'Acme' } },
  ],
}

const ORPHAN: Deal = {
  id: 5,
  name: 'Orphan deal',
  organization: null,
  main_contact: null,
  stage: 'proposal',
  value: 10_000,
  probability: 50,
  close_date: '2026-12-01',
  position: 0,
  expected_revenue: 5_000,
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

/** answer: what the server sends back for a save, on top of what was sent */
function setup(props: Partial<Parameters<typeof DealForm>[0]> = {}, answer: object = {}) {
  const all = fakeFetch((method, path, body) => {
    if (method !== 'GET') return { status: 201, body: { id: 99, ...(body as object), ...answer } }
    const key = JSON.stringify([path.slice(1)]) as keyof typeof DATA
    return { status: 200, body: DATA[key] }
  })
  // Only the saves, not the refetches after them
  const calls = {
    get length() {
      return all.filter((c) => c.method !== 'GET').length
    },
    get 0() {
      return all.filter((c) => c.method !== 'GET')[0]
    },
  }
  const onOpenChange = vi.fn()
  renderWithApp(<DealForm open onOpenChange={onOpenChange} {...props} />, { data: DATA })
  return { calls, onOpenChange }
}

const save = () => screen.getByRole('button', { name: 'Save' })
const field = (name: string) => screen.getByRole('textbox', { name })
// The label gains a required mark at Won and Lost.
const closeDate = () => screen.getByLabelText(/^Close date/) as HTMLInputElement

async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }))
  await userEvent.click(await screen.findByRole('option', { name: option }))
}

async function fillRequired(value = '12500') {
  await userEvent.type(field('Name'), 'Acme renewal')
  await choose('Organization', 'Acme')
  await userEvent.type(field('Value ($)'), value)
}

describe('DealForm', () => {
  it('needs a name, an organization and a value before it can be saved', async () => {
    setup()
    expect(save()).toBeDisabled()
    await userEvent.type(field('Name'), 'Acme renewal')
    expect(save()).toBeDisabled()
    await choose('Organization', 'Acme')
    expect(save()).toBeDisabled()
    await userEvent.type(field('Value ($)'), '500')
    expect(save()).toBeEnabled()
  })

  it('takes a whole number of dollars, 0 or more', async () => {
    const { calls } = setup()
    await fillRequired('-5')
    await userEvent.click(save())
    expect(await screen.findByText('Enter a whole number, 0 or more.')).toBeInTheDocument()
    await userEvent.clear(field('Value ($)'))
    await userEvent.type(field('Value ($)'), '12.5')
    await userEvent.click(save())
    expect(await screen.findByText('Enter a whole number, 0 or more.')).toBeInTheDocument()
    // The most the database holds is 2,147,483,647.
    await userEvent.clear(field('Value ($)'))
    await userEvent.type(field('Value ($)'), '2,147,483,648')
    await userEvent.click(save())
    expect(await screen.findByText('Enter 2,147,483,647 or less.')).toBeInTheDocument()
    expect(calls.length).toBe(0)

    await userEvent.clear(field('Value ($)'))
    await userEvent.type(field('Value ($)'), '$12,500')
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].body).toMatchObject({ value: 12_500, organization_id: 1, stage: 'new', probability: 10 })
  })

  it('takes a probability from 0 to 100', async () => {
    const { calls } = setup()
    await fillRequired()
    await userEvent.clear(field('Probability (%)'))
    await userEvent.type(field('Probability (%)'), '101')
    await userEvent.click(save())
    expect(await screen.findByText('Enter a whole number from 0 to 100.')).toBeInTheDocument()
    await userEvent.clear(field('Probability (%)'))
    await userEvent.type(field('Probability (%)'), '35')
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].body).toMatchObject({ probability: 35 })
  })

  it("fills in the new stage's probability, and today for Won or Lost", async () => {
    setup()
    expect(field('Probability (%)')).toHaveValue('10')
    await choose('Stage', 'Proposal')
    expect(field('Probability (%)')).toHaveValue('50')
    expect(closeDate()).toHaveValue('')
    await choose('Stage', 'Won')
    expect(field('Probability (%)')).toHaveValue('100')
    expect(closeDate()).toHaveValue('2026-11-19')
    await choose('Stage', 'Lost')
    expect(field('Probability (%)')).toHaveValue('0')
  })

  it('puts the close date back when the stage goes from Won back to an open one', async () => {
    setup({ deal: { ...ORPHAN, organization: { id: 1, name: 'Acme' } } })
    expect(closeDate()).toHaveValue('2026-12-01')
    await choose('Stage', 'Won')
    expect(closeDate()).toHaveValue('2026-11-19')
    await choose('Stage', 'Lost')
    await choose('Stage', 'Negotiation')
    expect(closeDate()).toHaveValue('2026-12-01')
    // A date changed by hand after the form filled in today is kept.
    await choose('Stage', 'Won')
    await userEvent.clear(closeDate())
    await userEvent.type(closeDate(), '2026-11-18')
    await choose('Stage', 'Proposal')
    expect(closeDate()).toHaveValue('2026-11-18')
  })

  it("puts back the deal's own close date and probability when the stage returns to it", async () => {
    const won: Deal = {
      ...ORPHAN,
      organization: { id: 1, name: 'Acme' },
      stage: 'won',
      probability: 100,
      close_date: '2026-08-01',
    }
    const { calls } = setup({ deal: won })
    await choose('Stage', 'Lost')
    expect(closeDate()).toHaveValue('2026-11-19')
    await choose('Stage', 'Won')
    expect(closeDate()).toHaveValue('2026-08-01')
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].body).toMatchObject({ stage: 'won', close_date: '2026-08-01' })
  })

  it('keeps a probability set by hand when the stage goes away and comes back', async () => {
    setup({ deal: { ...ORPHAN, organization: { id: 1, name: 'Acme' }, probability: 60, set_by_hand: true } })
    await choose('Stage', 'Negotiation')
    expect(field('Probability (%)')).toHaveValue('75')
    await choose('Stage', 'Proposal')
    expect(field('Probability (%)')).toHaveValue('60')
  })

  it('says what happened when an edit wins the deal', async () => {
    const effects = { close_date_set: true, contact_now_customer: { id: 10, name: 'Zoe Acme' } }
    setup({ deal: { ...ORPHAN, organization: { id: 1, name: 'Acme' } } }, { effects })
    await choose('Stage', 'Won')
    await userEvent.click(save())
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith('Orphan deal won. Close date set to 2026-11-19. Zoe Acme is now a customer.'),
    )
  })

  it('gives no message for an edit that keeps the stage', async () => {
    const { calls } = setup(
      { deal: { ...ORPHAN, organization: { id: 1, name: 'Acme' } } },
      { effects: { close_date_set: false, contact_now_customer: null } },
    )
    await userEvent.type(field('Name'), ' 2')
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(toast).not.toHaveBeenCalled()
  })

  it("can't save a won or lost deal with its close date cleared", async () => {
    const won: Deal = {
      ...ORPHAN,
      organization: { id: 1, name: 'Acme' },
      stage: 'won',
      probability: 100,
      close_date: '2026-11-10',
    }
    const { calls } = setup({ deal: won })
    expect(save()).toBeEnabled()
    await userEvent.clear(closeDate())
    expect(save()).toBeDisabled()
    await userEvent.type(closeDate(), '2026-11-12')
    expect(save()).toBeEnabled()
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].body).toMatchObject({ stage: 'won', close_date: '2026-11-12' })
  })

  it('lets a new deal at Won leave the close date for the server to fill in', async () => {
    const { calls } = setup({ initialStage: 'won' })
    expect(screen.getByText('Today if left empty.')).toBeInTheDocument()
    await fillRequired()
    expect(save()).toBeEnabled()
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].body).toMatchObject({ stage: 'won', close_date: null })
  })

  it('fixes the probability at Won and Lost', async () => {
    const { calls } = setup({ initialStage: 'won' })
    expect(field('Probability (%)')).toBeDisabled()
    expect(field('Probability (%)')).toHaveValue('100')
    await fillRequired()
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0].body).toMatchObject({ stage: 'won', probability: 100 })
  })

  it("lists the organization's contacts first", async () => {
    setup()
    await choose('Organization', 'Acme')
    await userEvent.click(screen.getByRole('combobox', { name: 'Main contact' }))
    const listbox = await screen.findByRole('listbox')
    expect(
      within(listbox)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['No main contact', 'Zoe Acme', 'Adam Globex', 'Ben Nobody'])
    expect(listbox).toHaveTextContent('Acme contacts')
  })

  it('keeps what was typed when fresh data arrives while the form is open', async () => {
    fakeFetch(() => ({ status: 200, body: {} }))
    const { rerender } = renderWithApp(<DealForm open onOpenChange={() => {}} deal={ORPHAN} />, { data: DATA })
    await userEvent.clear(field('Probability (%)'))
    await userEvent.type(field('Probability (%)'), '80')
    // A refetch gives the page a new object for the same deal.
    rerender(<DealForm open onOpenChange={() => {}} deal={{ ...ORPHAN, updated_at: '2026-11-19T13:00:00Z' }} />)
    expect(field('Probability (%)')).toHaveValue('80')
  })

  it("can't save a deal with no organization until one is chosen", async () => {
    const { calls } = setup({ deal: ORPHAN })
    expect(screen.getByText('This deal has no organization. Choose one to save it.')).toBeInTheDocument()
    expect(field('Name')).toHaveValue('Orphan deal')
    expect(save()).toBeDisabled()
    await choose('Organization', 'Globex')
    expect(save()).toBeEnabled()
    await userEvent.click(save())
    await waitFor(() => expect(calls.length).toBe(1))
    expect(calls[0]).toMatchObject({ method: 'PATCH', path: '/deals/5', body: { organization_id: 2 } })
  })
})
