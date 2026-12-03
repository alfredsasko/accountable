import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Pencil } from 'lucide-react'
import Facts from '@/components/Facts'
import NotFound from '@/components/NotFound'
import Panel from '@/components/Panel'
import AddedLine from '@/components/AddedLine'
import RecordHeader from '@/components/RecordHeader'
import Skeleton, { Loading, SkeletonPanel } from '@/components/Skeleton'
import { ApiError } from '@/lib/api'
import { money, percent } from '@/lib/format'
import LogActivity from '@/features/activities/LogActivity'
import Timeline from '@/features/activities/Timeline'
import { useTimeline } from '@/features/activities/api'
import { useDeal } from '@/features/deals/api'
import DealForm from '@/features/deals/DealForm'
import DeleteDeal from '@/features/deals/DeleteDeal'
import LateBadge from '@/features/deals/LateBadge'
import StageBar from '@/features/deals/StageBar'
import StagePill from '@/features/deals/StagePill'
import History from '@/features/history/History'
import styles from '@/components/RecordPage.module.css'

export default function DealPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  // Once deleted, the page stops asking for the record: React Router leaves the
  // page in a transition, so it's still on screen while its data is dropped.
  const [deleted, setDeleted] = useState(false)
  const deal = useDeal(id, !deleted)
  const timeline = useTimeline({ dealId: id }, !deleted)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (deal.error instanceof ApiError && deal.error.status === 404) {
    return <NotFound what="deal" back="/deals" backLabel="Back to Deals" />
  }
  if (!deal.data) {
    return (
      <Loading label="Loading the deal">
        <Skeleton height={28} width={320} style={{ marginBottom: 24 }} />
        <SkeletonPanel height={56} className={styles.skeletonGap} />
        <div className={styles.columns}>
          <SkeletonPanel height={300} />
          <SkeletonPanel height={420} />
        </div>
      </Loading>
    )
  }

  const d = deal.data
  return (
    <>
      <RecordHeader
        title={d.name}
        badges={
          <>
            <StagePill stageKey={d.stage} />
            {d.days_late !== null && <LateBadge daysLate={d.days_late} />}
          </>
        }
        added={<AddedLine record={d} />}
        onEdit={() => setEditing(true)}
        onDelete={() => setDeleting(true)}
      />
      <Panel as="div" className={styles.stageBar}>
        <StageBar deal={d} />
      </Panel>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <Panel title="Details">
            <Facts
              items={[
                { label: 'Value', value: <span className="num">{money(d.value)}</span>, testId: 'deal-value' },
                {
                  label: 'Probability',
                  testId: 'deal-probability',
                  value: d.set_by_hand ? (
                    <span className={styles.hand}>
                      <Pencil size={11} strokeWidth={2.5} aria-hidden="true" />
                      <span className="num">{percent(d.probability)}</span> Set by hand
                    </span>
                  ) : (
                    <span className="num">{percent(d.probability)}</span>
                  ),
                },
                {
                  label: 'Expected revenue',
                  value: <span className="num">{money(d.expected_revenue)}</span>,
                  testId: 'deal-expected',
                },
                {
                  label: 'Close date',
                  testId: 'deal-close-date',
                  value: d.close_date ? (
                    <span className="num">{d.close_date}</span>
                  ) : (
                    <span className="muted">None</span>
                  ),
                },
                {
                  label: 'Organization',
                  testId: 'deal-organization',
                  value: d.organization ? (
                    <Link to={`/organizations/${d.organization.id}`}>{d.organization.name}</Link>
                  ) : (
                    <span className="muted">No organization</span>
                  ),
                },
                {
                  label: 'Main contact',
                  testId: 'deal-contact',
                  value: d.main_contact ? (
                    <Link to={`/contacts/${d.main_contact.id}`}>{d.main_contact.name}</Link>
                  ) : (
                    <span className="muted">None</span>
                  ),
                },
              ]}
            />
          </Panel>
          <History kind="deal" id={d.id} enabled={!deleted} />
        </div>
        <div className={styles.stack}>
          <LogActivity dealId={d.id} />
          <Panel title="Timeline">
            <Timeline entries={timeline.data} />
          </Panel>
        </div>
      </div>
      {editing && <DealForm open onOpenChange={setEditing} deal={d} />}
      <DeleteDeal
        deal={d}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={() => {
          setDeleted(true)
          navigate('/deals')
        }}
      />
    </>
  )
}
