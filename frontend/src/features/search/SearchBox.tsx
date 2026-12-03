import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Briefcase, Building2, Search, User, type LucideIcon } from 'lucide-react'
import StagePill from '@/features/deals/StagePill'
import { useSearch } from './api'
import { highlight } from './highlight'
import type { SearchResults } from './types'
import styles from './SearchBox.module.css'

type Row = { key: string; href: string; name: string; icon: LucideIcon; aside: ReactNode }
type Group = { title: string; rows: Row[] }

const LISTBOX_ID = 'search-results'
const optionId = (index: number) => `search-option-${index}`

function groupsOf(results: SearchResults | undefined): Group[] {
  if (!results) return []
  const groups: Group[] = [
    {
      title: 'Organizations',
      rows: results.organizations.map((o) => ({
        key: `o${o.id}`,
        href: `/organizations/${o.id}`,
        name: o.name,
        icon: Building2,
        aside: o.industry,
      })),
    },
    {
      title: 'Contacts',
      rows: results.contacts.map((c) => ({
        key: `c${c.id}`,
        href: `/contacts/${c.id}`,
        name: c.name,
        icon: User,
        aside: c.organization?.name,
      })),
    },
    {
      title: 'Deals',
      rows: results.deals.map((d) => ({
        key: `d${d.id}`,
        href: `/deals/${d.id}`,
        name: d.name,
        icon: Briefcase,
        aside: (
          <>
            {d.organization?.name}
            <StagePill stageKey={d.stage} />
          </>
        ),
      })),
    },
  ]
  return groups.filter((group) => group.rows.length > 0)
}

/** True while the person is typing somewhere else, or a dialog is open, when "/" mustn't jump to search. */
function slashIsBusy(target: EventTarget | null): boolean {
  const typing = target instanceof Element && !!target.closest('input, textarea, select, [contenteditable="true"]')
  return typing || !!document.querySelector('[role="dialog"], [role="alertdialog"]')
}

function Name({ name, text }: { name: string; text: string }) {
  return (
    <span className={styles.name}>
      {highlight(name, text).map((part, i) =>
        part.match ? (
          <strong key={i} className={styles.match}>
            {part.text}
          </strong>
        ) : (
          part.text
        ),
      )}
    </span>
  )
}

function countText(n: number): string {
  return n === 1 ? '1 result' : `${n} results`
}

/** The top bar's search: organizations, contacts and deals by part of their name (search.md). */
export default function SearchBox() {
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()
  const search = useSearch(text)

  const groups = groupsOf(search.data)
  const rows = groups.flatMap((group) => group.rows)
  const showing = open && text.trim() !== ''

  useEffect(() => {
    function onKeyDown(event: globalThis.KeyboardEvent) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || slashIsBusy(event.target)) return
      event.preventDefault()
      input.current?.focus()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  /** Opens the list. Reopened on the same text, it searches again, so a record a
   *  teammate deleted or renamed meanwhile doesn't linger. The last results stay
   *  until the new ones arrive. */
  function reopen() {
    if (!open && text.trim() !== '') void search.refetch()
    setOpen(true)
  }

  function openRow(row: Row) {
    setText('')
    setOpen(false)
    setActive(-1)
    navigate(row.href)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      reopen()
      if (rows.length === 0) return
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((current) => Math.min(Math.max(current + step, 0), rows.length - 1))
    } else if (event.key === 'Enter' && showing && rows[active]) {
      event.preventDefault()
      openRow(rows[active])
    } else if (event.key === 'Escape') {
      if (showing) setOpen(false)
      else setText('')
      setActive(-1)
    }
  }

  function panel(): ReactNode {
    if (search.isError && !search.data) return <p className={styles.message}>Couldn't search. Try again.</p>
    if (!search.data) return <p className={styles.message}>Searching…</p>
    if (rows.length === 0) return <p className={styles.message}>No matches for '{text.trim()}'.</p>
    let index = 0
    return groups.map((group) => (
      <div key={group.title} role="group" aria-labelledby={`search-group-${group.title}`} className={styles.group}>
        <div id={`search-group-${group.title}`} role="presentation" className={styles.heading}>
          {group.title}
        </div>
        {group.rows.map((row) => {
          const i = index++
          const Icon = row.icon
          return (
            // The keyboard reaches the rows through the box (aria-activedescendant).
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <div
              key={row.key}
              id={optionId(i)}
              role="option"
              tabIndex={-1}
              aria-selected={i === active}
              className={`${styles.row} ${i === active ? styles.active : ''}`}
              // Keeps the focus in the box, so the list doesn't close before the click.
              onMouseDown={(event) => event.preventDefault()}
              onMouseMove={() => setActive(i)}
              onClick={() => openRow(row)}
            >
              <Icon size={16} className={styles.icon} aria-hidden="true" />
              <Name name={row.name} text={text} />
              <span className={styles.aside}>{row.aside}</span>
            </div>
          )
        })}
      </div>
    ))
  }

  return (
    <div className={styles.search}>
      <Search size={16} className={styles.searchIcon} aria-hidden="true" />
      <input
        ref={input}
        className={styles.input}
        type="text"
        role="combobox"
        aria-label="Search"
        aria-expanded={showing}
        aria-controls={LISTBOX_ID}
        aria-autocomplete="list"
        aria-activedescendant={showing && rows[active] ? optionId(active) : undefined}
        placeholder="Search organizations, contacts and deals"
        autoComplete="off"
        spellCheck={false}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onFocus={reopen}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {!text && (
        <kbd className={styles.hint} aria-hidden="true">
          /
        </kbd>
      )}
      <div id={LISTBOX_ID} role="listbox" aria-label="Search results" className={styles.results} hidden={!showing}>
        {showing && panel()}
      </div>
      <span role="status" className="visually-hidden">
        {showing && search.data ? countText(rows.length) : ''}
      </span>
    </div>
  )
}
