import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Plus } from 'lucide-react'
import DataTable, { type TableColumn } from '@/components/DataTable'
import SegmentedControl from '@/components/SegmentedControl'
import { useContacts } from '@/features/contacts/api'
import ContactForm from '@/features/contacts/ContactForm'
import DeleteContact from '@/features/contacts/DeleteContact'
import StatusPill, { STATUSES, statusName, type Status } from '@/features/contacts/StatusPill'
import type { Contact } from '@/features/contacts/types'

const COLUMNS: TableColumn<Contact>[] = [
  { id: 'name', header: 'Name', text: (c) => c.name },
  {
    id: 'status',
    header: 'Status',
    text: (c) => statusName(c.status),
    cell: (c) => <StatusPill status={c.status} />,
    width: '120px',
  },
  { id: 'organization', header: 'Organization', text: (c) => c.organization?.name ?? null },
  { id: 'job_title', header: 'Job title', text: (c) => c.job_title },
  { id: 'email', header: 'Email', text: (c) => c.email },
  { id: 'phone', header: 'Phone', text: (c) => c.phone, cell: (c) => <span className="num">{c.phone}</span> },
]

type Filter = 'all' | Status

export default function ContactsPage() {
  const contacts = useContacts()
  const [params, setParams] = useSearchParams()
  const filter = (params.get('status') as Filter | null) ?? 'all'
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Contact | null>(null)
  const [deleting, setDeleting] = useState<Contact | null>(null)

  const setFilter = (next: Filter) => {
    const updated = new URLSearchParams(params)
    if (next === 'all') updated.delete('status')
    else updated.set('status', next)
    setParams(updated, { replace: true })
  }
  const byStatus = useCallback((c: Contact) => filter === 'all' || c.status === filter, [filter])

  const all = contacts.data ?? []
  const options = [
    { value: 'all' as Filter, label: `All ${all.length}` },
    ...STATUSES.map((s) => ({
      value: s.key as Filter,
      label: `${s.name} ${all.filter((c) => c.status === s.key).length}`,
    })),
  ]

  return (
    <>
      <DataTable
        title="Contacts"
        noun={{ one: 'contact', many: 'contacts' }}
        rows={contacts.data}
        columns={COLUMNS}
        initialSort={{ id: 'name' }}
        rowKey={(c) => c.id}
        rowName={(c) => c.name}
        rowHref={(c) => `/contacts/${c.id}`}
        onEdit={setEditing}
        onDelete={setDeleting}
        filter={byStatus}
        toolbar={<SegmentedControl aria-label="Status" value={filter} onValueChange={setFilter} options={options} />}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={15} aria-hidden="true" />
            New contact
          </button>
        }
      />
      <ContactForm open={adding} onOpenChange={setAdding} />
      {editing && <ContactForm open onOpenChange={(open) => !open && setEditing(null)} contact={editing} />}
      {deleting && <DeleteContact contact={deleting} open onOpenChange={(open) => !open && setDeleting(null)} />}
    </>
  )
}
