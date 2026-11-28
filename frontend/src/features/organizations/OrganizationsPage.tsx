import { useState } from 'react'
import { Plus } from 'lucide-react'
import DataTable, { type TableColumn } from '@/components/DataTable'
import { money, websiteLabel, websiteUrl } from '@/lib/format'
import { useOrganizations } from '@/features/organizations/api'
import OrganizationForm from '@/features/organizations/OrganizationForm'
import DeleteOrganization from '@/features/organizations/DeleteOrganization'
import type { Organization } from '@/features/organizations/types'

const COLUMNS: TableColumn<Organization>[] = [
  { id: 'name', header: 'Name', text: (o) => o.name },
  { id: 'industry', header: 'Industry', text: (o) => o.industry },
  {
    id: 'website',
    header: 'Website',
    text: (o) => (o.website ? websiteLabel(o.website) : null),
    cell: (o) =>
      o.website ? (
        <a href={websiteUrl(o.website)} target="_blank" rel="noreferrer">
          {websiteLabel(o.website)}
        </a>
      ) : null,
  },
  {
    id: 'contacts',
    header: 'Contacts',
    text: (o) => String(o.contact_count),
    sortValue: (o) => o.contact_count,
    numeric: true,
  },
  {
    id: 'open_deals',
    header: 'Open deals',
    text: (o) => String(o.open_deal_count),
    sortValue: (o) => o.open_deal_count,
    numeric: true,
  },
  {
    id: 'open_value',
    header: 'Open value',
    text: (o) => money(o.open_value),
    sortValue: (o) => o.open_value,
    numeric: true,
  },
]

export default function OrganizationsPage() {
  const organizations = useOrganizations()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Organization | null>(null)
  const [deleting, setDeleting] = useState<Organization | null>(null)

  return (
    <>
      <DataTable
        title="Organizations"
        noun={{ one: 'organization', many: 'organizations' }}
        rows={organizations.data}
        columns={COLUMNS}
        initialSort={{ id: 'name' }}
        rowKey={(o) => o.id}
        rowName={(o) => o.name}
        rowHref={(o) => `/organizations/${o.id}`}
        onEdit={setEditing}
        onDelete={setDeleting}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={15} aria-hidden="true" />
            New organization
          </button>
        }
      />
      <OrganizationForm open={adding} onOpenChange={setAdding} />
      {editing && <OrganizationForm open onOpenChange={(open) => !open && setEditing(null)} organization={editing} />}
      {deleting && (
        <DeleteOrganization organization={deleting} open onOpenChange={(open) => !open && setDeleting(null)} />
      )}
    </>
  )
}
