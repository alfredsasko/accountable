import { useMemo, useState, type MouseEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type RowData,
  type SortingState,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, Pencil, Search, Trash2 } from 'lucide-react'
import PageHeader from '@/components/PageHeader'
import Panel from '@/components/Panel'
import Skeleton from '@/components/Skeleton'
import EmptyState from '@/components/EmptyState'
import { matches } from '@/lib/search'
import styles from './DataTable.module.css'

export type TableColumn<T> = {
  id: string
  header: string
  /** What the cell shows, as text. Search matches against it. */
  text: (row: T) => string | null
  /** What the column sorts by, if not its text. Null sorts last either way. */
  sortValue?: (row: T) => string | number | null
  /** How the cell looks, if not its text. */
  cell?: (row: T) => ReactNode
  /** Money, dates, percentages and counts: right-aligned in JetBrains Mono. */
  numeric?: boolean
  width?: string
}

type Props<T> = {
  title: string
  noun: { one: string; many: string }
  /** Undefined while loading */
  rows: T[] | undefined
  columns: TableColumn<T>[]
  initialSort: { id: string; desc?: boolean }
  rowKey: (row: T) => number
  rowName: (row: T) => string
  rowHref: (row: T) => string
  onEdit: (row: T) => void
  onDelete: (row: T) => void
  /** A filter on top of the search, such as the contacts' status filter */
  filter?: (row: T) => boolean
  /** Shown before the search box, such as a segmented control */
  toolbar?: ReactNode
  /** Shown after the search box, such as the New button */
  actions?: ReactNode
}

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() })

type SortKey = string | number | null

function compare(a: SortKey, b: SortKey): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), 'en', { sensitivity: 'base', numeric: true })
}

/** Search, sort and count over one page of rows, with edit and delete on each. */
export default function DataTable<T extends RowData>(props: Props<T>) {
  const {
    title,
    noun,
    rows,
    columns,
    initialSort,
    rowKey,
    rowName,
    rowHref,
    onEdit,
    onDelete,
    filter,
    toolbar,
    actions,
  } = props
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const navigate = useNavigate()
  const [sorting, setSorting] = useState<SortingState>([{ id: initialSort.id, desc: initialSort.desc ?? false }])

  const shown = useMemo(
    () =>
      (rows ?? []).filter(
        (row) =>
          (!filter || filter(row)) &&
          matches(
            query,
            columns.map((c) => c.text(row)),
          ),
      ),
    [rows, filter, query, columns],
  )

  const columnDefs = useMemo(
    () =>
      columns.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row: T) => {
          const value = column.sortValue ? column.sortValue(row) : column.text(row)
          return value === null || value === '' ? undefined : value
        },
        sortUndefined: 'last' as const,
        // A first click always sorts A to Z, smallest or soonest first.
        sortDescFirst: false,
        sortFn: (a: { getValue: (id: string) => unknown }, b: { getValue: (id: string) => unknown }, id: string) =>
          compare(a.getValue(id) as SortKey, b.getValue(id) as SortKey),
      })),
    [columns],
  )

  const table = useTable({
    features,
    // The column shape above matches what Table needs; its generics are wide.
    columns: columnDefs as never,
    data: shown,
    state: { sorting },
    onSortingChange: setSorting,
    enableSortingRemoval: false,
    getRowId: (row: T) => String(rowKey(row)),
  })

  const setQuery = (value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set('q', value)
    else next.delete('q')
    setParams(next, { replace: true })
  }

  const total = rows?.length ?? 0
  const filtered = shown.length !== total
  const countLabel =
    rows === undefined
      ? undefined
      : filtered
        ? `${shown.length} of ${total} ${noun.many}`
        : `${total} ${total === 1 ? noun.one : noun.many}`
  const byId = new Map(columns.map((c) => [c.id, c]))

  const openRow = (event: MouseEvent, row: T) => {
    if ((event.target as HTMLElement).closest('a, button')) return
    navigate(rowHref(row))
  }

  return (
    <>
      <PageHeader title={title} chip={countLabel}>
        {toolbar}
        <label className="search">
          <Search size={15} aria-hidden="true" />
          <span className="visually-hidden">Search {noun.many}</span>
          <input
            className="input"
            type="search"
            placeholder={`Search ${noun.many}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {actions}
      </PageHeader>

      <Panel as="div" className={styles.panel}>
        <table className={styles.table}>
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const column = byId.get(header.column.id)!
                  const sorted = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      className={column.numeric ? styles.numeric : undefined}
                      style={{ width: column.width }}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    >
                      <button type="button" className={styles.sort} onClick={header.column.getToggleSortingHandler()}>
                        {column.header}
                        {sorted === 'asc' && <ArrowUp size={13} aria-hidden="true" />}
                        {sorted === 'desc' && <ArrowDown size={13} aria-hidden="true" />}
                      </button>
                    </th>
                  )
                })}
                <th className={styles.actionsHead}>
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            ))}
          </thead>
          <tbody>
            {rows === undefined &&
              Array.from({ length: 8 }, (_, i) => (
                <tr key={i} className={styles.skeletonRow} aria-hidden="true">
                  {columns.map((column) => (
                    <td key={column.id}>
                      <Skeleton
                        height={12}
                        width={column.numeric ? '60%' : '75%'}
                        style={column.numeric ? { marginLeft: 'auto' } : undefined}
                      />
                    </td>
                  ))}
                  <td />
                </tr>
              ))}
            {table.getRowModel().rows.map((row) => {
              const original = row.original as T
              const name = rowName(original)
              return (
                <tr key={row.id} className={styles.row} onClick={(event) => openRow(event, original)}>
                  {columns.map((column, i) => (
                    <td key={column.id} className={column.numeric ? `${styles.numeric} num` : undefined}>
                      {i === 0 ? (
                        <Link to={rowHref(original)} className={styles.name}>
                          {column.cell ? column.cell(original) : column.text(original)}
                        </Link>
                      ) : column.cell ? (
                        column.cell(original)
                      ) : (
                        column.text(original)
                      )}
                    </td>
                  ))}
                  <td className={styles.actions}>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${name}`}
                      onClick={() => onEdit(original)}
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${name}`}
                      onClick={() => onDelete(original)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows !== undefined && shown.length === 0 && (
          <EmptyState compact>
            {total === 0
              ? `No ${noun.many} yet.`
              : query.trim()
                ? `No ${noun.many} match '${query.trim()}'.`
                : `No ${noun.many} match this filter.`}
          </EmptyState>
        )}
      </Panel>
    </>
  )
}
