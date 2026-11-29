import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import Panel from '@/components/Panel'
import EmptyState from '@/components/EmptyState'
import { money, moneyShort } from '@/lib/format'
import type { Bucket, Dashboard } from '@/features/dashboard/types'
import styles from './WonCharts.module.css'

const AXIS = { fontFamily: 'var(--mono)', fontSize: 11, fill: 'var(--ink-muted)' }

type Point = Bucket & { lastValue?: number }

function range(bucket: Bucket, today: string) {
  const end = bucket.end > today ? today : bucket.end
  return bucket.start === end ? bucket.start : `${bucket.start} to ${end}`
}

function ChartTip({
  active,
  payload,
  today,
  show,
}: {
  active?: boolean
  payload?: { payload: Point }[]
  today: string
  show: 'revenue' | 'deals'
}) {
  if (!active || !payload?.length) return null
  const bucket = payload[0].payload
  const future = bucket.revenue_running === null
  return (
    <div className={styles.tip}>
      <strong className="num">{future ? `From ${bucket.start}` : range(bucket, today)}</strong>
      {future ? (
        <div>Still to come</div>
      ) : show === 'revenue' ? (
        <div>
          Running total <span className="num">{money(bucket.revenue_running ?? 0)}</span>
        </div>
      ) : (
        <div>
          Deals won <span className="num">{bucket.deals_won}</span>
        </div>
      )}
    </div>
  )
}

/** The end of the line: a dot with the running total above it, as in mockup 4. */
function EndLabel(props: { cx?: number; cy?: number; index?: number; payload?: Point; last: number }) {
  const { cx, cy, index, payload, last } = props
  if (index !== last || cx === undefined || cy === undefined || !payload) return <g />
  return (
    <g>
      <circle cx={cx} cy={cy} r={5} fill="var(--sea-green-text)" stroke="var(--panel)" strokeWidth={2} />
      <text x={cx} y={cy - 14} textAnchor="middle" className={styles.endLabel}>
        {money(payload.revenue_running ?? 0)}
      </text>
    </g>
  )
}

type Props = { data: Dashboard }

/** The Revenue won line and the Deals won bars, one point or bar per week or month. */
export default function WonCharts({ data }: Props) {
  const unit = data.period.bucket === 'week' ? 'week' : 'month'
  const last = data.buckets.reduce((at, b, i) => (b.revenue_running !== null ? i : at), -1)

  if (data.won.deals_won === 0) {
    return (
      <>
        <Panel title="Revenue won" aside={`Running total, ${unit} by ${unit}`}>
          <EmptyState compact>No deals won in this period yet.</EmptyState>
        </Panel>
        <Panel title="Deals won" aside={`Each ${unit}`}>
          <EmptyState compact>No deals won in this period yet.</EmptyState>
        </Panel>
      </>
    )
  }

  return (
    <>
      <Panel title="Revenue won" aside={`Running total, ${unit} by ${unit}`}>
        <div
          className={styles.chart}
          role="img"
          aria-label={`Revenue won, running total by ${unit}`}
          data-testid="revenue-chart"
        >
          <ResponsiveContainer width="100%" height={230}>
            <AreaChart data={data.buckets} margin={{ top: 28, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              {/* A band scale puts each point in the middle of its week, lined up with the bars below */}
              <XAxis
                dataKey="label"
                scale="band"
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                interval={0}
                tickMargin={8}
              />
              <YAxis
                tickFormatter={moneyShort}
                tick={AXIS}
                tickLine={false}
                axisLine={false}
                width={56}
                tickCount={4}
              />
              {/* filterNull off, so future buckets (no values yet) still get "Still to come". */}
              <Tooltip
                filterNull={false}
                content={<ChartTip today={data.today} show="revenue" />}
                cursor={{ stroke: 'var(--box)', strokeWidth: 1 }}
              />
              <Area
                type="linear"
                dataKey="revenue_running"
                stroke="var(--sea-green-text)"
                strokeWidth={2.5}
                fill="var(--sea-green)"
                fillOpacity={0.12}
                isAnimationActive={false}
                dot={(dotProps) => <EndLabel key={dotProps.index} {...dotProps} last={last} />}
                activeDot={{ r: 4, fill: 'var(--sea-green-text)', stroke: 'var(--panel)', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title="Deals won" aside={`Each ${unit}`}>
        <div className={styles.chart} role="img" aria-label={`Deals won each ${unit}`} data-testid="deals-chart">
          <ResponsiveContainer width="100%" height={170}>
            <BarChart data={data.buckets} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--grid)" />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} tickMargin={8} />
              <YAxis allowDecimals={false} tick={AXIS} tickLine={false} axisLine={false} width={56} tickCount={3} />
              <Tooltip
                filterNull={false}
                content={<ChartTip today={data.today} show="deals" />}
                cursor={{ fill: 'var(--tint)' }}
              />
              <Bar
                dataKey="deals_won"
                fill="var(--won)"
                radius={[4, 4, 0, 0]}
                maxBarSize={24}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
    </>
  )
}
