import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeFetch, renderWithApp } from '@/test/render'
import SearchBox from './SearchBox'
import type { SearchResults } from './types'

const ACME: SearchResults = {
  organizations: [
    { id: 1, name: 'Acme Freight', industry: 'Logistics' },
    { id: 2, name: 'Big Acme Holdings', industry: null },
  ],
  contacts: [
    { id: 3, name: 'Dana Acme', organization: { id: 1, name: 'Acme Freight' } },
    { id: 4, name: 'Acme Solo', organization: null },
  ],
  deals: [
    { id: 5, name: 'Acme renewal', organization: { id: 1, name: 'Acme Freight' }, stage: 'negotiation' },
    { id: 6, name: 'Acme fleet expansion', organization: { id: 1, name: 'Acme Freight' }, stage: 'won' },
    { id: 7, name: 'Acme pilot', organization: null, stage: 'new' },
  ],
}
const NOTHING: SearchResults = { organizations: [], contacts: [], deals: [] }

function server(answer: (q: string) => { status: number; body?: unknown } = () => ({ status: 200, body: ACME })) {
  return fakeFetch((_method, path) => answer(new URLSearchParams(path.split('?')[1]).get('q') ?? ''))
}

function setup(answer?: Parameters<typeof server>[0], extra: React.ReactNode = null) {
  const calls = server(answer)
  renderWithApp(
    <>
      <SearchBox />
      {extra}
    </>,
    { path: '/deals' },
  )
  return { calls, box: screen.getByRole('combobox', { name: 'Search' }) }
}

const options = () => screen.getAllByRole('option')
const box = () => screen.getByRole('combobox', { name: 'Search' })
const location = () => screen.getByTestId('location')

afterEach(() => vi.unstubAllGlobals())

describe('SearchBox', () => {
  it('shows the results in three groups, with the matched part in semibold', async () => {
    const { box } = setup()
    await userEvent.type(box, 'acme')
    const list = screen.getByRole('listbox', { name: 'Search results' })
    const groups = await within(list).findAllByRole('group')
    expect(groups).toHaveLength(3)
    expect(groups[0]).toHaveAccessibleName('Organizations')
    expect(groups[1]).toHaveAccessibleName('Contacts')
    expect(groups[2]).toHaveAccessibleName('Deals')
    expect(within(groups[0]).getAllByRole('option')[0]).toHaveTextContent('Acme FreightLogistics')
    expect(within(groups[1]).getAllByRole('option')[0]).toHaveTextContent('Dana AcmeAcme Freight')
    expect(within(groups[2]).getAllByRole('option')[0]).toHaveTextContent('Acme renewalAcme FreightNegotiation')
    expect(within(groups[0]).getAllByRole('option')[1].querySelector('strong')).toHaveTextContent('Acme')
  })

  it('leaves out a group with no results', async () => {
    const { box } = setup(() => ({ status: 200, body: { ...NOTHING, deals: ACME.deals } }))
    await userEvent.type(box, 'acme')
    expect(await screen.findAllByRole('group')).toHaveLength(1)
    expect(screen.getByText('Deals')).toBeInTheDocument()
    expect(screen.queryByText('Organizations')).toBeNull()
  })

  it('says "Searching…" until the first results arrive', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    )
    renderWithApp(<SearchBox />)
    await userEvent.type(screen.getByRole('combobox'), 'acme')
    expect(screen.getByText('Searching…')).toBeInTheDocument()
  })

  it('says when nothing matches, and when the search fails', async () => {
    const { box } = setup((q) => (q === 'xyz' ? { status: 200, body: NOTHING } : { status: 400, body: {} }))
    await userEvent.type(box, 'xyz')
    expect(await screen.findByText("No matches for 'xyz'.")).toBeInTheDocument()
    await userEvent.clear(box)
    await userEvent.type(box, 'boom')
    expect(await screen.findByText("Couldn't search. Try again.")).toBeInTheDocument()
  })

  it('moves through the rows with the arrows, across groups, and Enter opens one', async () => {
    const { box } = setup()
    await userEvent.type(box, 'acme')
    await screen.findAllByRole('option')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(options()[2]).toHaveAttribute('aria-selected', 'true')
    expect(box).toHaveAttribute('aria-activedescendant', options()[2].id)
    await userEvent.keyboard('{ArrowUp}')
    expect(options()[1]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(options()[6]).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Enter}')
    expect(location()).toHaveTextContent('/deals/7')
  })

  it('opens a record with a click, then clears the box and closes the list', async () => {
    const { box } = setup()
    await userEvent.type(box, 'acme')
    await userEvent.click(await screen.findByRole('option', { name: /Dana Acme/ }))
    expect(location()).toHaveTextContent('/contacts/3')
    expect(box).toHaveValue('')
    expect(screen.queryByRole('option')).toBeNull()
    expect(box).toHaveAttribute('aria-expanded', 'false')
  })

  it('closes with Escape, and a second Escape clears the box', async () => {
    const { box } = setup()
    await userEvent.type(box, 'acme')
    await screen.findAllByRole('option')
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('option')).toBeNull()
    expect(box).toHaveValue('acme')
    await userEvent.keyboard('{Escape}')
    expect(box).toHaveValue('')
  })

  it('is a combobox that announces the number of results', async () => {
    const { box } = setup()
    expect(box).toHaveAttribute('aria-expanded', 'false')
    await userEvent.type(box, 'acme')
    expect(await screen.findByText('7 results')).toHaveAttribute('role', 'status')
    expect(box).toHaveAttribute('aria-expanded', 'true')
    expect(box).toHaveAttribute('aria-controls', screen.getByRole('listbox').id)
  })

  it('searches for each text, and keeps the last results while the next arrive', async () => {
    let answerSlowly: (() => void) | null = null
    const calls = server()
    vi.mocked(fetch).mockImplementation(async (url) => {
      calls.push({ method: 'GET', path: String(url), body: undefined })
      if (String(url).endsWith('acme%20f')) await new Promise<void>((resolve) => (answerSlowly = resolve))
      return new Response(
        JSON.stringify(
          String(url).endsWith('acme%20f') ? { ...NOTHING, organizations: [ACME.organizations[0]] } : ACME,
        ),
      )
    })
    renderWithApp(<SearchBox />)
    const box = screen.getByRole('combobox')
    await userEvent.type(box, 'acme')
    await screen.findAllByRole('option')
    await userEvent.type(box, ' f')
    expect(calls.map((c) => c.path)).toContain('/api/search?q=acme%20f')
    expect(options()).toHaveLength(7)
    answerSlowly!()
    await vi.waitFor(() => expect(options()).toHaveLength(1))
  })

  it.each([
    ['clicking outside, then in the box again', () => userEvent.click(document.body), () => userEvent.click(box())],
    ['Escape, then an arrow key', () => userEvent.keyboard('{Escape}'), () => userEvent.keyboard('{ArrowDown}')],
  ])(
    'searches again when the list reopens after %s, keeping the last results meanwhile',
    async (_how, close, reopen) => {
      let deleted = false
      setup(() => ({ status: 200, body: deleted ? { ...ACME, deals: [] } : ACME }))
      const answerWith = vi.mocked(fetch).getMockImplementation()!
      await userEvent.type(box(), 'acme')
      expect(await screen.findAllByRole('option')).toHaveLength(7)
      await close()
      expect(screen.queryByRole('option')).toBeNull()

      // While the list was closed, a teammate deleted the three deals it showed.
      deleted = true
      let answer: () => void = () => {}
      vi.mocked(fetch).mockImplementation(async (url, init) => {
        await new Promise<void>((resolve) => (answer = resolve))
        return answerWith(String(url), init)
      })
      const sent = vi.mocked(fetch).mock.calls.length
      await reopen()
      await vi.waitFor(() => expect(vi.mocked(fetch).mock.calls.length).toBe(sent + 1))
      expect(options()).toHaveLength(7)
      answer()
      await vi.waitFor(() => expect(options()).toHaveLength(4))
    },
  )

  it('"/" puts the focus in the box, but not from another field or with a dialog open', async () => {
    setup(undefined, <input aria-label="Other field" />)
    const box = screen.getByRole('combobox')
    await userEvent.keyboard('/')
    expect(box).toHaveFocus()
    expect(box).toHaveValue('')

    await userEvent.click(screen.getByRole('textbox', { name: 'Other field' }))
    await userEvent.keyboard('a/b')
    expect(screen.getByRole('textbox', { name: 'Other field' })).toHaveValue('a/b')
    expect(box).not.toHaveFocus()

    const dialog = document.createElement('div')
    dialog.setAttribute('role', 'dialog')
    document.body.append(dialog)
    ;(document.activeElement as HTMLElement).blur()
    await userEvent.keyboard('/')
    expect(box).not.toHaveFocus()
    dialog.remove()
  })
})
