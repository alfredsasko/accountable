"""Dashboard periods, chart buckets and follow-up ranges. Pure functions, no database.

Fiscal years and quarters are calendar years and quarters. Weeks run Monday to
Sunday, and the first and last weeks of a period are cut at its edges.
"""

import calendar
from dataclasses import dataclass
from datetime import date, timedelta
from typing import Literal

PeriodKey = Literal["qtd", "ytd", "last_quarter", "last_year"]
FollowUpKey = Literal["week", "month", "quarter"]


@dataclass(frozen=True)
class Period:
    key: PeriodKey
    start: date
    # The last day counted: today for a to-date period.
    end: date
    # Where the chart's axis ends: the end of the quarter or year.
    axis_end: date
    bucket: Literal["week", "month"]


@dataclass(frozen=True)
class Bucket:
    start: date
    end: date
    label: str


def quarter_start(day: date) -> date:
    return date(day.year, 3 * ((day.month - 1) // 3) + 1, 1)


def quarter_end(day: date) -> date:
    last_month = 3 * ((day.month - 1) // 3) + 3
    return month_end(date(day.year, last_month, 1))


def month_end(day: date) -> date:
    return date(day.year, day.month, calendar.monthrange(day.year, day.month)[1])


def period(key: str, today: date) -> Period:
    if key == "qtd":
        return Period(key, quarter_start(today), today, quarter_end(today), "week")
    if key == "ytd":
        return Period(key, date(today.year, 1, 1), today, date(today.year, 12, 31), "month")
    if key == "last_quarter":
        end = quarter_start(today) - timedelta(days=1)
        return Period(key, quarter_start(end), end, end, "week")
    if key == "last_year":
        year = today.year - 1
        return Period(key, date(year, 1, 1), date(year, 12, 31), date(year, 12, 31), "month")
    raise ValueError(f"Unknown period: {key}")


def buckets(p: Period) -> list[Bucket]:
    """The weeks or months from the period's start to the end of its axis."""
    result: list[Bucket] = []
    start = p.start
    while start <= p.axis_end:
        if p.bucket == "week":
            end = min(start + timedelta(days=6 - start.weekday()), p.axis_end)
            label = start.strftime("%m-%d")
        else:
            end = min(month_end(start), p.axis_end)
            label = start.strftime("%Y-%m")
        result.append(Bucket(start, end, label))
        start = end + timedelta(days=1)
    return result


def follow_up_range(key: str, today: date) -> tuple[date, str]:
    """The last day of the follow-up range, and its heading."""
    if key == "week":
        return today + timedelta(days=6 - today.weekday()), "Due by Sunday"
    if key == "month":
        return month_end(today), "Due by month end"
    if key == "quarter":
        return quarter_end(today), "Due by quarter end"
    raise ValueError(f"Unknown follow-up range: {key}")
