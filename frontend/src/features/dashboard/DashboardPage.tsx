import { useState, type ReactNode } from 'react'
import Panel from '@/components/Panel'
import SegmentedControl from '@/components/SegmentedControl'
import Skeleton, { Loading, SkeletonPanel } from '@/components/Skeleton'
import { count, money, percent } from '@/lib/format'
import { useMeta } from '@/lib/meta'
import { useDashboard } from '@/features/dashboard/api'
import FollowUps from '@/features/dashboard/FollowUps'
import Funnel from '@/features/dashboard/Funnel'
import Greeting from '@/features/dashboard/Greeting'
import RecentActivity from '@/features/dashboard/RecentActivity'
import WonCharts from '@/features/dashboard/WonCharts'
import type { Dashboard, FollowUpKey, PeriodKey } from '@/features/dashboard/types'
import styles from './DashboardPage.module.css'

const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: 'qtd', label: 'Quarter to date' },
  { value: 'ytd', label: 'Year to date' },
  { value: 'last_quarter', label: 'Last quarter' },
  { value: 'last_year', label: 'Last year' },
]

const CLOSED_IN: Record<PeriodKey, string> = {
  qtd: 'Of deals closed this quarter',
  ytd: 'Of deals closed this year',
  last_quarter: 'Of deals closed last quarter',
  last_year: 'Of deals closed last year',
}

function Tile({ label, value, note, testId }: { label: string; value: string; note: ReactNode; testId: string }) {
  return (
    <Panel as="div" className={styles.tile}>
      <div className={styles.label}>{label}</div>
      <div className={styles.value} data-testid={testId}>
        {value}
      </div>
      <div className={styles.note}>{note}</div>
    </Panel>
  )
}

function Won({ data, period, onPeriod }: { data: Dashboard; period: PeriodKey; onPeriod: (p: PeriodKey) => void }) {
  const p = data.period
  const toDate = p.key === 'qtd' || p.key === 'ytd'
  return (
    <>
      <div className={styles.sect}>
        <h2>Won</h2>
        <SegmentedControl aria-label="Period" value={period} onValueChange={onPeriod} options={PERIODS} />
      </div>
      <div className={`${styles.tiles} ${styles.three}`}>
        <Tile
          label="Revenue won"
          value={money(data.won.revenue)}
          testId="revenue-won"
          note={
            <>
              <span className="num">{p.start}</span> to {toDate ? 'today' : <span className="num">{p.end}</span>}
            </>
          }
        />
        <Tile
          label="Deals won"
          value={String(data.won.deals_won)}
          testId="deals-won"
          note={
            <>
              <b>{data.won.deals_lost}</b> lost in the same period
            </>
          }
        />
        <Tile label="Win rate" value={percent(data.won.win_rate)} testId="win-rate" note={CLOSED_IN[p.key]} />
      </div>
      <WonCharts data={data} />
    </>
  )
}

function OpenToday({ data }: { data: Dashboard }) {
  const late = data.open.late
  return (
    <>
      <div className={styles.sect}>
        <h2>Open today</h2>
        <span className={styles.sub}>{late ? `${count(late, 'deal')} running late` : 'No deals running late'}</span>
      </div>
      <div className={`${styles.tiles} ${styles.two}`}>
        <Tile
          label="Open pipeline"
          value={money(data.open.value)}
          testId="open-value"
          note={
            <>
              <b>{data.open.count}</b> open {data.open.count === 1 ? 'deal' : 'deals'}
            </>
          }
        />
        <Tile
          label="Expected revenue"
          value={money(data.open.expected_revenue)}
          testId="open-expected"
          note="Value × probability of close"
        />
      </div>
      <Funnel funnel={data.funnel} />
    </>
  )
}

function DashboardSkeleton() {
  return (
    <Loading label="Loading the dashboard">
      <div className={styles.dash}>
        <div className={styles.col}>
          <Skeleton height={32} width={360} />
          <div className={`${styles.tiles} ${styles.three}`}>
            <SkeletonPanel height={124} />
            <SkeletonPanel height={124} />
            <SkeletonPanel height={124} />
          </div>
          <SkeletonPanel height={310} />
          <SkeletonPanel height={250} />
        </div>
        <div className={styles.col}>
          <SkeletonPanel height={420} />
          <SkeletonPanel height={520} />
        </div>
      </div>
    </Loading>
  )
}

export default function DashboardPage() {
  const meta = useMeta()
  const [period, setPeriod] = useState<PeriodKey>('qtd')
  const [range, setRange] = useState<FollowUpKey>('week')
  const dashboard = useDashboard(period, range)
  const data = dashboard.data

  return (
    <div className={styles.page}>
      {meta.data ? (
        <Greeting today={meta.data.today} />
      ) : (
        <Skeleton height={70} width={320} style={{ margin: '8px 0 24px' }} />
      )}
      {data ? (
        <div className={styles.dash}>
          <div className={styles.col}>
            <Won data={data} period={period} onPeriod={setPeriod} />
            <OpenToday data={data} />
          </div>
          <div className={styles.col}>
            <FollowUps data={data} range={range} onRangeChange={setRange} />
            <RecentActivity entries={data.recent_activity} />
          </div>
        </div>
      ) : (
        <DashboardSkeleton />
      )}
    </div>
  )
}
