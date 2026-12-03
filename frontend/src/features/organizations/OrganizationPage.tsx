import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import NotFound from '@/components/NotFound'
import Panel from '@/components/Panel'
import AddedLine from '@/components/AddedLine'
import RecordHeader, { Detail } from '@/components/RecordHeader'
import Skeleton, { Loading, SkeletonPanel } from '@/components/Skeleton'
import { ApiError } from '@/lib/api'
import { count, money, websiteLabel, websiteUrl } from '@/lib/format'
import StatusPill from '@/features/contacts/StatusPill'
import StagePill from '@/features/deals/StagePill'
import { useOrganization } from '@/features/organizations/api'
import OrganizationForm from '@/features/organizations/OrganizationForm'
import DeleteOrganization from '@/features/organizations/DeleteOrganization'
import History from '@/features/history/History'
import styles from '@/components/RecordPage.module.css'

export default function OrganizationPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  // Once deleted, the page stops asking for the record: React Router leaves the
  // page in a transition, so it's still on screen while its data is dropped.
  const [deleted, setDeleted] = useState(false)
  const organization = useOrganization(id, !deleted)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)

  if (organization.error instanceof ApiError && organization.error.status === 404) {
    return <NotFound what="organization" back="/organizations" backLabel="Back to Organizations" />
  }
  if (!organization.data) {
    return (
      <Loading label="Loading the organization">
        <Skeleton height={28} width={280} style={{ marginBottom: 24 }} />
        <div className={styles.tiles}>
          <SkeletonPanel height={110} />
          <SkeletonPanel height={110} />
        </div>
        <div className={styles.columns}>
          <SkeletonPanel height={260} />
          <SkeletonPanel height={360} />
        </div>
      </Loading>
    )
  }

  const o = organization.data
  return (
    <>
      <RecordHeader
        title={o.name}
        details={
          <>
            {o.industry && <Detail>{o.industry}</Detail>}
            {o.website && (
              <Detail>
                <a href={websiteUrl(o.website)} target="_blank" rel="noreferrer">
                  {websiteLabel(o.website)}
                </a>
              </Detail>
            )}
          </>
        }
        notes={o.notes}
        added={<AddedLine record={o} />}
        onEdit={() => setEditing(true)}
        onDelete={() => setDeleting(true)}
      />
      <div className={styles.tiles}>
        <Panel>
          <div className={styles.tileLabel}>Open pipeline</div>
          <div className={styles.tileValue} data-testid="org-open-value">
            {money(o.open_value)}
          </div>
          <div className={styles.tileNote}>{count(o.open_deal_count, 'open deal')}</div>
        </Panel>
        <Panel>
          <div className={styles.tileLabel}>Value won to date</div>
          <div className={styles.tileValue} data-testid="org-won-value">
            {money(o.won_value)}
          </div>
          <div className={styles.tileNote}>{count(o.deals.filter((d) => d.stage === 'won').length, 'deal')} won</div>
        </Panel>
      </div>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <Panel title="Contacts" aside={count(o.contacts.length, 'contact')}>
            {o.contacts.length ? (
              <ul className={styles.list} aria-label="Contacts">
                {o.contacts.map((c) => (
                  <li key={c.id} className={styles.item} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}>
                    <div style={{ minWidth: 0 }}>
                      <Link to={`/contacts/${c.id}`} className={styles.itemName} style={{ display: 'block' }}>
                        {c.name}
                      </Link>
                      <div className={styles.itemSub}>{[c.job_title, c.email].filter(Boolean).join(' · ') || ' '}</div>
                    </div>
                    <StatusPill status={c.status} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.empty}>No contacts yet.</p>
            )}
          </Panel>
          <History kind="organization" id={o.id} enabled={!deleted} />
        </div>
        <Panel title="Deals" aside={count(o.deals.length, 'deal')}>
          {o.deals.length ? (
            <ul className={styles.list} aria-label="Deals">
              {o.deals.map((d) => (
                <li key={d.id} className={styles.item} style={{ gridTemplateColumns: 'minmax(0, 1fr) auto 90px 90px' }}>
                  <Link to={`/deals/${d.id}`} className={styles.itemName}>
                    {d.name}
                  </Link>
                  <StagePill stageKey={d.stage} />
                  <span className={`${styles.itemFigure} num`}>{money(d.value)}</span>
                  <span className={`${styles.itemFigure} num muted`}>{d.close_date}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={styles.empty}>No deals yet.</p>
          )}
        </Panel>
      </div>
      {editing && <OrganizationForm open onOpenChange={setEditing} organization={o} />}
      <DeleteOrganization
        organization={o}
        open={deleting}
        onOpenChange={setDeleting}
        onDeleted={() => {
          setDeleted(true)
          navigate('/organizations')
        }}
      />
    </>
  )
}
