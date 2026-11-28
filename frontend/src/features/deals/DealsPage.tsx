import { useState } from 'react'
import { Pencil, Plus } from 'lucide-react'
import DataTable, { type TableColumn } from '@/components/DataTable'
import { money, percent } from '@/lib/format'
import { useDeals } from '@/features/deals/api'
import DealForm from '@/features/deals/DealForm'
import DeleteDeal from '@/features/deals/DeleteDeal'
import StagePill from '@/features/deals/StagePill'
import LateBadge from '@/features/deals/LateBadge'
import { STAGES, stageName } from '@/features/deals/stages'
import type { Deal } from '@/features/deals/types'
import styles from './DealsPage.module.css'

const COLUMNS: TableColumn<Deal>[] = [
  { id: 'name', header: 'Name', text: (d) => d.name },
  {
    id: 'organization',
    header: 'Organization',
    text: (d) => d.organization?.name ?? 'No organization',
    sortValue: (d) => d.organization?.name ?? null,
    cell: (d) => (d.organization ? d.organization.name : <span className="muted">No organization</span>),
  },
  { id: 'main_contact', header: 'Main contact', text: (d) => d.main_contact?.name ?? null },
  {
    id: 'stage',
    header: 'Stage',
    text: (d) => stageName(d.stage),
    sortValue: (d) => STAGES.findIndex((s) => s.key === d.stage),
    cell: (d) => <StagePill stageKey={d.stage} />,
  },
  { id: 'value', header: 'Value', text: (d) => money(d.value), sortValue: (d) => d.value, numeric: true },
  {
    id: 'probability',
    header: 'Probability',
    text: (d) => percent(d.probability),
    sortValue: (d) => d.probability,
    numeric: true,
    cell: (d) =>
      d.set_by_hand ? (
        <span className={styles.hand} title="Set by hand">
          <Pencil size={11} strokeWidth={2.5} aria-label="Set by hand" />
          {percent(d.probability)}
        </span>
      ) : (
        percent(d.probability)
      ),
  },
  {
    id: 'expected_revenue',
    header: 'Expected revenue',
    text: (d) => money(d.expected_revenue),
    sortValue: (d) => d.expected_revenue,
    numeric: true,
  },
  {
    id: 'close_date',
    header: 'Close date',
    text: (d) => d.close_date,
    numeric: true,
    cell: (d) => (
      <span className={styles.close}>
        {d.days_late !== null && <LateBadge daysLate={d.days_late} size="small" />}
        {d.close_date}
      </span>
    ),
  },
]

export default function DealsPage() {
  const deals = useDeals()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Deal | null>(null)
  const [deleting, setDeleting] = useState<Deal | null>(null)

  return (
    <>
      <DataTable
        title="Deals"
        noun={{ one: 'deal', many: 'deals' }}
        rows={deals.data}
        columns={COLUMNS}
        // Soonest first, with undated deals last
        initialSort={{ id: 'close_date' }}
        rowKey={(d) => d.id}
        rowName={(d) => d.name}
        rowHref={(d) => `/deals/${d.id}`}
        onEdit={setEditing}
        onDelete={setDeleting}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
            <Plus size={15} aria-hidden="true" />
            New deal
          </button>
        }
      />
      <DealForm open={adding} onOpenChange={setAdding} />
      {editing && <DealForm open onOpenChange={(open) => !open && setEditing(null)} deal={editing} />}
      {deleting && <DeleteDeal deal={deleting} open onOpenChange={(open) => !open && setDeleting(null)} />}
    </>
  )
}
