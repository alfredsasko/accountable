import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import DataTable, { type TableColumn } from '@/components/DataTable'
import { renderWithApp } from '@/test/render'

type Row = { id: number; name: string; company: string; closes: string | null; value: number }

// 60 contacts: 12 at Acme, the rest at Globex. Every fifth one has no date.
const ROWS: Row[] = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1,
  name: `Person ${String(i + 1).padStart(2, '0')}`,
  company: i < 12 ? 'Acme' : 'Globex',
  closes: i % 5 === 4 ? null : `2026-${String((i % 12) + 1).padStart(2, '0')}-10`,
  value: (i * 7919) % 1000,
}))

const COLUMNS: TableColumn<Row>[] = [
  { id: 'name', header: 'Name', text: (r) => r.name },
  { id: 'company', header: 'Company', text: (r) => r.company },
  { id: 'closes', header: 'Close date', text: (r) => r.closes, numeric: true },
  { id: 'value', header: 'Value', text: (r) => `$${r.value}`, sortValue: (r) => r.value, numeric: true },
]

function setup(path = '/contacts', sort = { id: 'name' }) {
  const onEdit = vi.fn()
  const onDelete = vi.fn()
  const result = renderWithApp(
    <DataTable
      title="Contacts"
      noun={{ one: 'contact', many: 'contacts' }}
      rows={ROWS}
      columns={COLUMNS}
      initialSort={sort}
      rowKey={(r) => r.id}
      rowName={(r) => r.name}
      rowHref={(r) => `/contacts/${r.id}`}
      onEdit={onEdit}
      onDelete={onDelete}
    />,
    { path },
  )
  return { ...result, onEdit, onDelete }
}

const bodyRows = () => within(screen.getAllByRole('rowgroup')[1]).getAllByRole('row')
const firstCells = (column: number) => bodyRows().map((row) => within(row).getAllByRole('cell')[column].textContent)

describe('DataTable', () => {
  it('counts the rows, and searches with the count', async () => {
    setup()
    expect(screen.getByText('60 contacts')).toBeInTheDocument()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'acme')
    expect(screen.getByText('12 of 60 contacts')).toBeInTheDocument()
    expect(bodyRows()).toHaveLength(12)
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts?q=acme')
  })

  it('starts from the search in the address', () => {
    setup('/contacts?q=Person 0')
    expect(screen.getByText('9 of 60 contacts')).toBeInTheDocument()
  })

  it('says when nothing matches', async () => {
    setup()
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search contacts' }), 'xyz')
    expect(screen.getByText("No contacts match 'xyz'.")).toBeInTheDocument()
  })

  it('sorts both ways, with the arrow', async () => {
    setup()
    const name = screen.getByRole('columnheader', { name: /Name/ })
    expect(name).toHaveAttribute('aria-sort', 'ascending')
    expect(firstCells(0)[0]).toBe('Person 01')
    await userEvent.click(within(name).getByRole('button'))
    expect(name).toHaveAttribute('aria-sort', 'descending')
    expect(firstCells(0)[0]).toBe('Person 60')

    const value = screen.getByRole('columnheader', { name: /Value/ })
    await userEvent.click(within(value).getByRole('button'))
    expect(value).toHaveAttribute('aria-sort', 'ascending')
    expect(name).toHaveAttribute('aria-sort', 'none')
    const values = firstCells(3).map((v) => Number(v!.slice(1)))
    expect(values).toEqual([...values].sort((a, b) => a - b))
  })

  it('puts undated rows last both ways', async () => {
    setup('/contacts', { id: 'closes' })
    let dates = firstCells(2)
    expect(dates.slice(-12).every((d) => d === '')).toBe(true)
    expect(dates.slice(0, 48)).toEqual([...dates.slice(0, 48)].sort())
    await userEvent.click(within(screen.getByRole('columnheader', { name: /Close date/ })).getByRole('button'))
    dates = firstCells(2)
    expect(dates.slice(-12).every((d) => d === '')).toBe(true)
    expect(dates.slice(0, 48)).toEqual([...dates.slice(0, 48)].sort().reverse())
  })

  it('opens the record on a row click, but not from the action buttons', async () => {
    const { onEdit, onDelete } = setup()
    await userEvent.click(screen.getByRole('button', { name: 'Edit Person 02' }))
    expect(onEdit).toHaveBeenCalledWith(ROWS[1])
    await userEvent.click(screen.getByRole('button', { name: 'Delete Person 03' }))
    expect(onDelete).toHaveBeenCalledWith(ROWS[2])
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/contacts$/)

    const row = screen.getByRole('button', { name: 'Edit Person 05' }).closest('tr')!
    await userEvent.click(within(row).getAllByRole('cell')[1])
    expect(screen.getByTestId('location')).toHaveTextContent('/contacts/5')
  })

  it('clears the search from the address when the box is emptied', async () => {
    setup('/contacts?q=acme')
    expect(screen.getByText('12 of 60 contacts')).toBeInTheDocument()
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search contacts' }))
    expect(screen.getByText('60 contacts')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/contacts$/)
  })

  it('shows placeholder rows and no count while loading', () => {
    renderTable({ rows: undefined })
    expect(screen.queryByText(/^\d+ contacts?$/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(screen.queryByText('No contacts yet.')).not.toBeInTheDocument()
  })

  it('says when there are no rows yet, and counts one in the singular', () => {
    const { rerender } = renderTable({ rows: [] })
    expect(screen.getByText('No contacts yet.')).toBeInTheDocument()
    expect(screen.getByText('0 contacts')).toBeInTheDocument()
    rerender(table({ rows: ROWS.slice(0, 1) }))
    expect(screen.getByText('1 contact')).toBeInTheDocument()
  })

  it('applies a filter on top of the search, with its own message', () => {
    const { rerender } = renderTable({ filter: (r) => r.company === 'Acme' })
    expect(screen.getByText('12 of 60 contacts')).toBeInTheDocument()
    rerender(table({ filter: () => false }))
    expect(screen.getByText('No contacts match this filter.')).toBeInTheDocument()
  })

  it('shows the toolbar and actions around the search box', () => {
    renderTable({ toolbar: <span>Status filter</span>, actions: <button type="button">New contact</button> })
    expect(screen.getByText('Status filter')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'New contact' })).toBeInTheDocument()
  })
})

type TableProps = Partial<Parameters<typeof DataTable<Row>>[0]>

function table(props: TableProps = {}) {
  return (
    <DataTable
      title="Contacts"
      noun={{ one: 'contact', many: 'contacts' }}
      rows={ROWS}
      columns={COLUMNS}
      initialSort={{ id: 'name' }}
      rowKey={(r) => r.id}
      rowName={(r) => r.name}
      rowHref={(r) => `/contacts/${r.id}`}
      onEdit={() => {}}
      onDelete={() => {}}
      {...props}
    />
  )
}

function renderTable(props: TableProps = {}) {
  return renderWithApp(table(props), { path: '/contacts' })
}
