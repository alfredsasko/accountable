import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { STAGES, type StageKey } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import PipelinePage from '@/features/pipeline/PipelinePage'
import { applyMove, columnTotals, summarize } from '@/features/pipeline/board'
import type { Board } from '@/features/pipeline/types'
import { fakeFetch, renderWithApp } from '@/test/render'

const toast = vi.hoisted(() => vi.fn())
vi.mock('sonner', () => ({ toast }))

const META = { today: '2026-11-19', now: '2026-11-19T09:00:00Z', quarter_start: '2026-10-01', stages: [] }

function deal(id: number, name: string, stage: StageKey, value: number, extra: Partial<Deal> = {}): Deal {
  const probability = STAGES.find((s) => s.key === stage)!.probability
  return {
    id,
    name,
    organization: { id: 1, name: 'Acme' },
    main_contact: null,
    stage,
    value,
    probability,
    close_date: '2026-12-31',
    position: 0,
    expected_revenue: Math.floor((value * probability + 50) / 100),
    days_late: null,
    set_by_hand: false,
    created_at: '2026-11-01T10:00:00Z',
    created_by: null,
    updated_at: '2026-11-01T10:00:00Z',
    updated_by: null,
    ...extra,
  }
}

function makeBoard(): Board {
  const byStage: Record<StageKey, Deal[]> = {
    new: [
      deal(1, 'Acme renewal', 'new', 10_000),
      deal(2, 'Globex pilot', 'new', 20_000, {
        organization: { id: 2, name: 'Globex' },
        main_contact: { id: 9, name: 'Hank Scorpio' },
      }),
    ],
    qualified: [deal(3, 'Initech seats', 'qualified', 40_000, { probability: 35, set_by_hand: true })],
    proposal: [
      deal(4, 'Umbrella audit', 'proposal', 8_000, { close_date: '2026-11-14', days_late: 5, organization: null }),
    ],
    negotiation: [],
    won: [deal(6, 'Hooli deal', 'won', 30_000, { close_date: '2026-11-02' })],
    lost: [],
  }
  const columns = STAGES.map((s) => ({ stage: s.key, deals: byStage[s.key], ...columnTotals(byStage[s.key]) }))
  return { quarter_start: '2026-10-01', columns, summary: summarize(columns) }
}

/** A server that keeps the board, and applies a move unless told to fail it. */
function setup({ path = '/pipeline', moveStatus = 200 } = {}) {
  let board = makeBoard()
  const calls = fakeFetch((method, p, body) => {
    if (method === 'POST' && p.endsWith('/move')) {
      if (moveStatus !== 200) return { status: moveStatus, body: { detail: 'No.' } }
      const id = Number(p.split('/')[2])
      const { stage, index } = body as { stage: StageKey; index: number }
      board = applyMove(board, id, stage, index, META.today)
      const moved = board.columns.flatMap((c) => c.deals).find((d) => d.id === id)!
      return { status: 200, body: { deal: moved, effects: { close_date_set: false, contact_now_customer: null } } }
    }
    if (method === 'POST' && p === '/deals') return { status: 201, body: deal(99, 'Fresh', 'new', 0, body as Deal) }
    if (p === '/meta') return { status: 200, body: META }
    if (p === '/organizations') return { status: 200, body: [{ id: 1, name: 'Acme' }] }
    if (p === '/pipeline') return { status: 200, body: board }
    return { status: 200, body: [] }
  })
  renderWithApp(<PipelinePage />, { path })
  return { calls }
}

const column = (name: string) => screen.getByRole('region', { name })
const cardNames = (name: string) =>
  Array.from(column(name).querySelectorAll('[data-deal-id]')).map((card) => card.firstElementChild?.textContent)

beforeEach(() => toast.mockReset())
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('PipelinePage', () => {
  it('shows a placeholder board while it loads', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    renderWithApp(<PipelinePage />)
    expect(screen.getByRole('status', { name: 'Loading the pipeline' })).toBeInTheDocument()
  })

  it('sums up the open pipeline and splits it by stage', async () => {
    setup()
    expect(await screen.findByTestId('open-pipeline')).toHaveTextContent('$78,000')
    expect(screen.getByText('4 open deals')).toBeInTheDocument()
    expect(screen.getByTestId('expected-revenue')).toHaveTextContent('$21,000')
    expect(screen.getByTestId('running-late')).toHaveTextContent('1')
    const summary = screen.getByRole('group', { name: 'Pipeline summary' })
    // 30k of 78k is in New, 40k in Qualified, 8k in Proposal.
    expect(summary).toHaveTextContent('New 38%')
    expect(summary).toHaveTextContent('Qualified 51%')
    expect(summary).toHaveTextContent('Proposal 10%')
    expect(summary).toHaveTextContent('Negotiation 0%')
  })

  it('shows a column per stage with its totals', async () => {
    setup()
    await screen.findByTestId('open-pipeline')
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual(STAGES.map((s) => s.name))
    const fresh = column('New')
    expect(within(fresh).getByLabelText('2 deals')).toBeInTheDocument()
    expect(within(fresh).getByTestId('column-value')).toHaveTextContent('$30,000')
    expect(within(fresh).getByTestId('column-expected')).toHaveTextContent('$3,000')
    // Won and Lost show this quarter's deals, and link to the rest.
    const won = column('Won')
    expect(within(won).getByText('This quarter')).toBeInTheDocument()
    expect(within(won).queryByTestId('column-expected')).not.toBeInTheDocument()
    expect(within(won).getByRole('link', { name: 'See all in Deals' })).toHaveAttribute('href', '/deals?q=Won')
  })

  it('shows what matters on each card', async () => {
    setup()
    await screen.findByTestId('open-pipeline')
    const acme = column('New').querySelector('[data-deal-id="1"]') as HTMLElement
    expect(acme).toHaveTextContent('Acme renewal')
    expect(acme).toHaveTextContent('Acme')
    expect(acme).toHaveTextContent('$10,000')
    expect(acme).toHaveTextContent('10%')
    expect(acme).toHaveTextContent('2026-12-31')

    const byHand = column('Qualified').querySelector('[data-deal-id="3"]') as HTMLElement
    expect(within(byHand).getByTitle('Set by hand')).toHaveTextContent('Set by hand: 35%')

    const late = column('Proposal').querySelector('[data-deal-id="4"]') as HTMLElement
    expect(late).toHaveTextContent('No organization')
    expect(late).toHaveTextContent('Late · 5 days')

    // A closed deal shows its value and close date only.
    const won = column('Won').querySelector('[data-deal-id="6"]') as HTMLElement
    expect(won).toHaveTextContent('Hooli deal$30,0002026-11-02')
  })

  it('filters the cards by deal, organization or contact, keeping the totals', async () => {
    setup()
    await screen.findByTestId('open-pipeline')
    const search = screen.getByRole('searchbox', { name: 'Search deals' })
    await userEvent.type(search, 'scorpio')
    expect(cardNames('New')).toEqual(['Globex pilot'])
    expect(cardNames('Qualified')).toEqual([])
    expect(screen.getByText('Showing 1 of 5 deals. Totals include all of them.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/pipeline?q=scorpio')
    expect(within(column('New')).getByTestId('column-value')).toHaveTextContent('$30,000')

    await userEvent.clear(search)
    await userEvent.type(search, 'initech')
    expect(cardNames('Qualified')).toEqual(['Initech seats'])
    await userEvent.clear(search)
    expect(screen.queryByText(/^Showing/)).not.toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/pipeline$/)
  })

  it('starts with the search from the address', async () => {
    setup({ path: '/pipeline?q=hooli' })
    await screen.findByTestId('open-pipeline')
    expect(screen.getByRole('searchbox', { name: 'Search deals' })).toHaveValue('hooli')
    expect(cardNames('Won')).toEqual(['Hooli deal'])
    expect(cardNames('New')).toEqual([])
  })

  it('opens a deal when its card is clicked or Enter is pressed on it', async () => {
    setup()
    await screen.findByTestId('open-pipeline')
    await userEvent.click(screen.getByText('Globex pilot'))
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/2')

    const card = column('Qualified').querySelector('[data-deal-id="3"]') as HTMLElement
    card.focus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByTestId('location')).toHaveTextContent('/deals/3')
  })

  it('opens the new deal form, at the stage of the column it was added from', async () => {
    setup()
    await screen.findByTestId('open-pipeline')
    await userEvent.click(screen.getByRole('button', { name: 'Add a deal at Proposal' }))
    const dialog = await screen.findByRole('dialog', { name: 'New deal' })
    expect(within(dialog).getByRole('combobox', { name: /Stage/ })).toHaveTextContent('Proposal')
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'New deal' }))
    const fresh = await screen.findByRole('dialog', { name: 'New deal' })
    expect(within(fresh).getByRole('combobox', { name: /Stage/ })).toHaveTextContent('New')
  })

  it("says where a deal went when it closed outside this quarter, so isn't on the board", async () => {
    const { calls } = setup()
    await screen.findByTestId('open-pipeline')
    await addWonDeal('2026-09-30')
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/deals')).toBe(true))
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        "Big win saved. It closed outside this quarter, so it's in Deals, not on the Pipeline.",
      ),
    )
  })

  it('says nothing more when a deal closed this quarter', async () => {
    const { calls } = setup()
    await screen.findByTestId('open-pipeline')
    await addWonDeal('2026-11-10')
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/deals')).toBe(true))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(toast).not.toHaveBeenCalled()
  })

  it('shows an empty board', async () => {
    const columns = STAGES.map((s) => ({ stage: s.key, deals: [], ...columnTotals([]) }))
    const empty = { quarter_start: '2026-10-01', columns, summary: summarize(columns) }
    fakeFetch((_method, p) => ({ status: 200, body: p === '/meta' ? META : p === '/pipeline' ? empty : [] }))
    renderWithApp(<PipelinePage />)
    expect(await screen.findByTestId('open-pipeline')).toHaveTextContent('$0')
    expect(screen.getByText('0 open deals')).toBeInTheDocument()
    expect(screen.getByRole('group', { name: 'Pipeline summary' })).toHaveTextContent('New 0%')
    expect(document.querySelectorAll('[data-deal-id]')).toHaveLength(0)
  })
})

/** Adds a deal from the Won column, closed on the given date. */
async function addWonDeal(closeDate: string) {
  await userEvent.click(screen.getByRole('button', { name: 'Add a deal at Won' }))
  const dialog = await screen.findByRole('dialog', { name: 'New deal' })
  await userEvent.type(within(dialog).getByRole('textbox', { name: /Name/ }), 'Big win')
  await userEvent.click(within(dialog).getByRole('combobox', { name: /Organization/ }))
  await userEvent.click(await screen.findByRole('option', { name: 'Acme' }))
  await userEvent.type(within(dialog).getByRole('textbox', { name: /Value/ }), '5000')
  fireEvent.change(within(dialog).getByLabelText(/^Close date/), { target: { value: closeDate } })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Save' }))
}

/** Lays the board out as jsdom can't: columns 300px apart, cards 80px apart. */
function layOutBoard() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const section = this.closest('[data-stage]')
    const box = (left: number, top: number, width: number, height: number) => ({
      x: left,
      y: top,
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
      toJSON: () => ({}),
    })
    if (!section) {
      // The lifted card floats outside the columns, over the card being moved.
      const moving = document.querySelector('[data-deal-id][aria-pressed="true"]')
      return moving ? moving.getBoundingClientRect() : box(0, 0, 0, 0)
    }
    const left = STAGES.findIndex((s) => s.key === section.getAttribute('data-stage')) * 300
    const card = this.closest('[data-deal-id]')
    if (card) {
      const index = Array.from(card.parentElement!.querySelectorAll(':scope > [data-deal-id]')).indexOf(card)
      return box(left, 100 + index * 80, 280, 70)
    }
    return box(left, 100, 280, 600)
  })
}

/** Lifts a card with Space, moves it with the arrow keys, and drops it with Space. */
async function moveWithKeys(card: HTMLElement, keys: string[]) {
  await press(card, 'Space')
  for (const key of keys) await press(document, key)
  await press(document, 'Space')
}

/** Once a card is lifted, dnd-kit listens on the document, from the next tick. */
async function press(target: HTMLElement | Document, code: string) {
  fireEvent.keyDown(target, { key: code === 'Space' ? ' ' : code, code })
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('PipelinePage, moving cards with the keyboard', () => {
  it('moves a card to the next stage and saves the move', async () => {
    const { calls } = setup()
    await screen.findByTestId('open-pipeline')
    layOutBoard()
    const card = column('Qualified').querySelector('[data-deal-id="3"]') as HTMLElement
    await moveWithKeys(card, ['ArrowRight'])
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')).toBeDefined())
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/deals/3/move',
      body: { stage: 'proposal', index: 0 },
    })
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Initech seats moved to Proposal.'))
    expect(cardNames('Proposal')).toEqual(['Initech seats', 'Umbrella audit'])
    expect(cardNames('Qualified')).toEqual([])
    expect(within(column('Proposal')).getByLabelText('2 deals')).toBeInTheDocument()
  })

  it('moves a card into an empty column', async () => {
    const { calls } = setup()
    await screen.findByTestId('open-pipeline')
    layOutBoard()
    const card = column('Proposal').querySelector('[data-deal-id="4"]') as HTMLElement
    await moveWithKeys(card, ['ArrowRight'])
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Umbrella audit moved to Negotiation.'))
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/deals/4/move',
      body: { stage: 'negotiation', index: 0 },
    })
    expect(cardNames('Negotiation')).toEqual(['Umbrella audit'])
  })

  it("places a card among all of a column's cards when a search hides some", async () => {
    const { calls } = setup({ path: '/pipeline?q=globex' })
    await screen.findByTestId('open-pipeline')
    layOutBoard()
    // Initech seats is in Qualified, but hidden by the search.
    expect(cardNames('Qualified')).toEqual([])
    const card = column('New').querySelector('[data-deal-id="2"]') as HTMLElement
    await moveWithKeys(card, ['ArrowRight'])
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Globex pilot moved to Qualified.'))
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/deals/2/move',
      body: { stage: 'qualified', index: 0 },
    })
    expect(cardNames('Qualified')).toEqual(['Globex pilot'])
  })

  it('puts the card back when the move fails', async () => {
    setup({ moveStatus: 500 })
    await screen.findByTestId('open-pipeline')
    layOutBoard()
    const card = column('Qualified').querySelector('[data-deal-id="3"]') as HTMLElement
    await moveWithKeys(card, ['ArrowRight'])
    await waitFor(() => expect(toast).toHaveBeenCalledWith("Couldn't move Initech seats. It's back where it was."))
    await waitFor(() => expect(cardNames('Qualified')).toEqual(['Initech seats']))
  })

  it('reorders a card within its column', async () => {
    const { calls } = setup()
    await screen.findByTestId('open-pipeline')
    layOutBoard()
    const card = column('New').querySelector('[data-deal-id="1"]') as HTMLElement
    await moveWithKeys(card, ['ArrowDown'])
    await waitFor(() => expect(calls.find((c) => c.method === 'POST')).toBeDefined())
    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/deals/1/move',
      body: { stage: 'new', index: 1 },
    })
    await waitFor(() => expect(cardNames('New')).toEqual(['Globex pilot', 'Acme renewal']))
    // Only a change of stage is worth a message.
    expect(toast).not.toHaveBeenCalled()
  })

  it('saves nothing when a card is dropped where it was, or put back with Escape', async () => {
    const { calls } = setup()
    await screen.findByTestId('open-pipeline')
    layOutBoard()
    const card = column('New').querySelector('[data-deal-id="2"]') as HTMLElement
    await moveWithKeys(card, [])
    await press(card, 'Space')
    await press(document, 'ArrowRight')
    await press(document, 'Escape')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
    expect(cardNames('New')).toEqual(['Acme renewal', 'Globex pilot'])
  })
})
