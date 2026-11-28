"""Everything the dashboard shows, in one call."""

from datetime import date

from sqlalchemy import Connection, select

from app.activities import service as activities_service
from app.core import clock
from app.core.schemas import Ref
from app.dashboard.periods import FollowUpKey, PeriodKey, buckets, follow_up_range, period
from app.dashboard.schemas import (
    BucketOut,
    Dashboard,
    FollowUp,
    FollowUps,
    FunnelRow,
    OpenFigures,
    PeriodOut,
    WonFigures,
)
from app.deals.stages import OPEN_STAGES, USUAL_PROBABILITY, is_late, total_expected_revenue
from app.tables import activities, contacts, deals


def _percent(part: int, whole: int) -> int | None:
    """A whole percent, rounded half up, or None when there's nothing to divide."""
    if whole == 0:
        return None
    return (200 * part + whole) // (2 * whole)


def _won_figures(conn: Connection, start: date, end: date) -> tuple[WonFigures, list]:
    closed = conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.close_date).where(
            deals.c.stage.in_(["won", "lost"]), deals.c.close_date >= start, deals.c.close_date <= end
        )
    ).all()
    won = [row for row in closed if row.stage == "won"]
    lost = [row for row in closed if row.stage == "lost"]
    figures = WonFigures(
        revenue=sum(row.value for row in won),
        deals_won=len(won),
        deals_lost=len(lost),
        win_rate=_percent(len(won), len(won) + len(lost)),
    )
    return figures, won


def _bucket_rows(p, won: list, today: date) -> list[BucketOut]:
    """Running revenue at the end of each bucket, or up to today in the current one.
    Buckets after today have no figures."""
    result = []
    running = 0
    for bucket in buckets(p):
        if bucket.start > today:
            result.append(
                BucketOut(start=bucket.start, end=bucket.end, label=bucket.label, revenue_running=None, deals_won=None)
            )
            continue
        last = min(bucket.end, today)
        in_bucket = [row for row in won if bucket.start <= row.close_date <= last]
        running += sum(row.value for row in in_bucket)
        result.append(
            BucketOut(
                start=bucket.start,
                end=bucket.end,
                label=bucket.label,
                revenue_running=running,
                deals_won=len(in_bucket),
            )
        )
    return result


def _open_figures(conn: Connection, today: date) -> tuple[OpenFigures, list[FunnelRow]]:
    rows = conn.execute(
        select(deals.c.stage, deals.c.value, deals.c.probability, deals.c.close_date).where(
            deals.c.stage.in_(OPEN_STAGES)
        )
    ).all()
    figures = OpenFigures(
        value=sum(row.value for row in rows),
        count=len(rows),
        expected_revenue=total_expected_revenue([(row.value, row.probability) for row in rows]),
        late=sum(1 for row in rows if is_late(row.stage, row.close_date, today)),
    )
    funnel = []
    for stage in OPEN_STAGES:
        in_stage = [row for row in rows if row.stage == stage]
        funnel.append(
            FunnelRow(
                stage=stage,
                probability=USUAL_PROBABILITY[stage],
                count=len(in_stage),
                value=sum(row.value for row in in_stage),
                expected_revenue=total_expected_revenue([(row.value, row.probability) for row in in_stage]),
            )
        )
    return figures, funnel


def _follow_ups(conn: Connection, key: FollowUpKey, today: date) -> FollowUps:
    """Every overdue follow-up, then the upcoming ones up to the end of the range.
    Both sorted by date."""
    range_end, label = follow_up_range(key, today)
    rows = conn.execute(
        select(
            activities,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
        )
        .select_from(
            activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id).outerjoin(
                deals, activities.c.deal_id == deals.c.id
            )
        )
        .where(
            activities.c.follow_up_date.is_not(None),
            activities.c.follow_up_done.is_(False),
            activities.c.follow_up_date <= range_end,
        )
        .order_by(activities.c.follow_up_date, activities.c.id)
    ).all()

    def item(row) -> FollowUp:
        overdue = (today - row.follow_up_date).days if row.follow_up_date < today else None
        return FollowUp(
            id=row.id,
            type=row.type,
            description=row.description,
            follow_up_date=row.follow_up_date,
            days_overdue=overdue,
            contact=Ref(id=row.contact_id, name=row.contact_name) if row.contact_id else None,
            deal=Ref(id=row.deal_id, name=row.deal_name) if row.deal_id else None,
        )

    items = [item(row) for row in rows]
    return FollowUps(
        key=key,
        range_end=range_end,
        label=label,
        overdue=[i for i in items if i.days_overdue is not None],
        upcoming=[i for i in items if i.days_overdue is None],
    )


def dashboard(conn: Connection, period_key: PeriodKey, follow_ups_key: FollowUpKey) -> Dashboard:
    today = clock.today()
    p = period(period_key, today)
    won, won_rows = _won_figures(conn, p.start, p.end)
    open_figures, funnel = _open_figures(conn, today)
    return Dashboard(
        today=today,
        period=PeriodOut(key=p.key, start=p.start, end=p.end, axis_end=p.axis_end, bucket=p.bucket),
        won=won,
        buckets=_bucket_rows(p, won_rows, today),
        open=open_figures,
        funnel=funnel,
        follow_ups=_follow_ups(conn, follow_ups_key, today),
        recent_activity=activities_service.recent_entries(conn, 10),
    )
