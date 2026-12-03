import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import NotFound from '@/components/NotFound'
import Panel from '@/components/Panel'
import AddedLine from '@/components/AddedLine'
import RecordHeader, { Detail } from '@/components/RecordHeader'
import Skeleton, { Loading, SkeletonPanel } from '@/components/Skeleton'
import { ApiError } from '@/lib/api'
import { money } from '@/lib/format'
import LogActivity from '@/features/activities/LogActivity'
import Timeline from '@/features/activities/Timeline'
import { useTimeline } from '@/features/activities/api'
import { useContact } from '@/features/contacts/api'
import ContactForm from '@/features/contacts/ContactForm'
import DeleteContact from '@/features/contacts/DeleteContact'
import StatusPill from '@/features/contacts/StatusPill'
import StagePill from '@/features/deals/StagePill'
import History from '@/features/history/History'
import styles from '@/components/RecordPage.module.css'

export default function ContactPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  // Once deleted, the page stops asking for the record: React Router leaves the
  // page in a transition, so it's still on screen while its data is dropped.
  const [deleted, setDeleted] = useState(false)
  const contact = useContact(id, !deleted)
  const timeline = useTimeline({ contactId: id }, !deleted)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (contact.error instanceof ApiError && contact.error.status === 404) {
    return <NotFound what="contact" back="/contacts" backLabel="Back to Contacts" />
  }
  if (!contact.data) {
    return (
      <Loading label="Loading the contact">
        <Skeleton height={28} width={280} style={{ marginBottom: 24 }} />
        <div className={styles.columns}>
          <SkeletonPanel height={240} />
          <SkeletonPanel height={420} />
        </div>
      </Loading>
    )
  }

  const c = contact.data
  return (
    <>
      <RecordHeader
        title={c.name}
        badges={<StatusPill status={c.status} />}
        details={
          <>
            {c.job_title && <Detail>{c.job_title}</Detail>}
            <Detail>
              {c.organization ? (
                <Link to={`/organizations/${c.organization.id}`}>{c.organization.name}</Link>
              ) : (
                'No organization'
              )}
            </Detail>
            {c.email && (
              <Detail>
                <a href={`mailto:${c.email}`}>{c.email}</a>
              </Detail>
            )}
            {c.phone && (
              <Detail>
                <span className="num">{c.phone}</span>
              </Detail>
            )}
          </>
        }
        added={<AddedLine record={c} />}
        onEdit={() => setEditing(true)}
        onDelete={() => setDeleting(true)}
      />
      <div className={styles.columns}>
        <div className={styles.stack}>
          <Panel title="Deals" aside={c.deals.length ? `Main contact on ${c.deals.length}` : undefined}>
            {c.deals.length ? (
              <ul className={styles.list}>
                {c.deals.map((deal) => (
                  <li key={deal.id} className={styles.item}>
                    <Link to={`/deals/${deal.id}`} className={styles.itemName}>
                      {deal.name}
                    </Link>
                    <StagePill stageKey={deal.stage} />
                    <span className={`${styles.itemFigure} num`}>{money(deal.value)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>Not the main contact on any deal.</p>
            )}
          </Panel>
          <History kind="contact" id={c.id} enabled={!deleted} />
        </div>
        <div className={styles.stack}>
          <LogActivity contactId={c.id} />
          <Panel title="Timeline">
            <Timeline entries={timeline.data} showDeal />
          </Panel>
        </div>
      </div>
      {editing && <ContactForm open onOpenChange={setEditing} contact={c} />}
      <DeleteContact
        contact={c}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={() => {
          setDeleted(true)
          navigate('/contacts')
        }}
      />
    </>
  )
}
