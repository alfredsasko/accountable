from datetime import date
from typing import Literal

from app.activities.schemas import ActivityType, TimelineEntry
from app.core.schemas import Model, Ref

PeriodKey = Literal["qtd", "ytd", "last_quarter", "last_year"]
FollowUpKey = Literal["week", "month", "quarter"]


class PeriodOut(Model):
    key: PeriodKey
    start: date
    end: date
    axis_end: date
    bucket: Literal["week", "month"]


class WonFigures(Model):
    revenue: int
    deals_won: int
    deals_lost: int
    # Whole percent, or None when nothing closed in the period.
    win_rate: int | None


class BucketOut(Model):
    start: date
    end: date
    label: str
    # None for buckets after today.
    revenue_running: int | None
    deals_won: int | None


class OpenFigures(Model):
    value: int
    count: int
    expected_revenue: int
    late: int


class FunnelRow(Model):
    stage: str
    probability: int
    count: int
    value: int
    expected_revenue: int


class FollowUp(Model):
    id: int
    type: ActivityType
    description: str
    follow_up_date: date
    days_overdue: int | None
    contact: Ref | None
    deal: Ref | None


class FollowUps(Model):
    key: FollowUpKey
    range_end: date
    label: str
    overdue: list[FollowUp]
    upcoming: list[FollowUp]


class Dashboard(Model):
    today: date
    period: PeriodOut
    won: WonFigures
    buckets: list[BucketOut]
    open: OpenFigures
    funnel: list[FunnelRow]
    follow_ups: FollowUps
    recent_activity: list[TimelineEntry]
