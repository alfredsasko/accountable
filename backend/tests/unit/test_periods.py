from datetime import date
from itertools import pairwise

import pytest

from app.dashboard.periods import buckets, follow_up_range, period, quarter_end, quarter_start


def d(text: str) -> date:
    return date.fromisoformat(text)


@pytest.mark.parametrize(
    "today, key, start, end, axis_end",
    [
        # An ordinary day
        ("2026-11-19", "qtd", "2026-10-01", "2026-11-19", "2026-12-31"),
        ("2026-11-19", "ytd", "2026-01-01", "2026-11-19", "2026-12-31"),
        ("2026-11-19", "last_quarter", "2026-07-01", "2026-09-30", "2026-09-30"),
        ("2026-11-19", "last_year", "2025-01-01", "2025-12-31", "2025-12-31"),
        # The first day of a quarter
        ("2026-10-01", "qtd", "2026-10-01", "2026-10-01", "2026-12-31"),
        ("2026-10-01", "last_quarter", "2026-07-01", "2026-09-30", "2026-09-30"),
        # January 1
        ("2027-01-01", "qtd", "2027-01-01", "2027-01-01", "2027-03-31"),
        ("2027-01-01", "ytd", "2027-01-01", "2027-01-01", "2027-12-31"),
        ("2027-01-01", "last_quarter", "2026-10-01", "2026-12-31", "2026-12-31"),
        ("2027-01-01", "last_year", "2026-01-01", "2026-12-31", "2026-12-31"),
        # December 31
        ("2026-12-31", "qtd", "2026-10-01", "2026-12-31", "2026-12-31"),
        ("2026-12-31", "ytd", "2026-01-01", "2026-12-31", "2026-12-31"),
        ("2026-12-31", "last_quarter", "2026-07-01", "2026-09-30", "2026-09-30"),
    ],
)
def test_periods(today, key, start, end, axis_end):
    p = period(key, d(today))
    assert (p.start, p.end, p.axis_end) == (d(start), d(end), d(axis_end))


def test_quarter_bounds():
    assert quarter_start(d("2026-02-14")) == d("2026-01-01")
    assert quarter_end(d("2026-02-14")) == d("2026-03-31")
    assert quarter_end(d("2026-05-01")) == d("2026-06-30")
    assert quarter_end(d("2026-09-30")) == d("2026-09-30")
    assert quarter_end(d("2026-12-01")) == d("2026-12-31")


def test_quarter_periods_use_weeks_and_year_periods_use_months():
    assert period("qtd", d("2026-11-19")).bucket == "week"
    assert period("last_quarter", d("2026-11-19")).bucket == "week"
    assert period("ytd", d("2026-11-19")).bucket == "month"
    assert period("last_year", d("2026-11-19")).bucket == "month"


def test_week_buckets_run_monday_to_sunday_cut_at_the_edges():
    weeks = buckets(period("qtd", d("2026-11-19")))
    # 2026-10-01 is a Thursday, so the first week is cut to Thursday to Sunday.
    assert (weeks[0].start, weeks[0].end) == (d("2026-10-01"), d("2026-10-04"))
    assert (weeks[1].start, weeks[1].end) == (d("2026-10-05"), d("2026-10-11"))
    # 2026-12-31 is a Thursday, so the last week is cut there.
    assert (weeks[-1].start, weeks[-1].end) == (d("2026-12-28"), d("2026-12-31"))
    assert len(weeks) == 14
    for week in weeks[1:]:
        assert week.start.weekday() == 0
    for week in weeks[:-1]:
        assert week.end.weekday() == 6
    # Back to back with no gaps
    for a, b in pairwise(weeks):
        assert (b.start - a.end).days == 1


def test_weeks_are_named_by_their_first_day():
    weeks = buckets(period("qtd", d("2026-11-19")))
    assert [w.label for w in weeks[:3]] == ["10-01", "10-05", "10-12"]
    assert weeks[7].label == "11-16"


def test_month_buckets_for_years():
    months = buckets(period("last_year", d("2026-11-19")))
    assert len(months) == 12
    assert (months[0].start, months[0].end, months[0].label) == (d("2025-01-01"), d("2025-01-31"), "2025-01")
    assert (months[1].start, months[1].end) == (d("2025-02-01"), d("2025-02-28"))
    assert (months[-1].start, months[-1].end, months[-1].label) == (d("2025-12-01"), d("2025-12-31"), "2025-12")
    # Year to date still runs the axis to December
    assert len(buckets(period("ytd", d("2026-11-19")))) == 12


def test_leap_year_february():
    months = buckets(period("ytd", d("2028-02-29")))
    assert (months[1].start, months[1].end) == (d("2028-02-01"), d("2028-02-29"))


def test_follow_up_range_this_week():
    # On a Sunday, "this week" is today only.
    assert follow_up_range("week", d("2026-11-22")) == (d("2026-11-22"), "Due by Sunday")
    # On a Monday, it runs to the next Sunday.
    assert follow_up_range("week", d("2026-11-23"))[0] == d("2026-11-29")
    # On a Thursday
    assert follow_up_range("week", d("2026-11-19"))[0] == d("2026-11-22")


def test_follow_up_range_month_and_quarter_end():
    assert follow_up_range("month", d("2026-11-19")) == (d("2026-11-30"), "Due by month end")
    assert follow_up_range("month", d("2026-12-31"))[0] == d("2026-12-31")
    assert follow_up_range("month", d("2028-02-10"))[0] == d("2028-02-29")
    assert follow_up_range("quarter", d("2026-11-19")) == (d("2026-12-31"), "Due by quarter end")
    assert follow_up_range("quarter", d("2026-10-01"))[0] == d("2026-12-31")
    assert follow_up_range("quarter", d("2026-03-31"))[0] == d("2026-03-31")


def test_unknown_keys_are_refused():
    with pytest.raises(ValueError):
        period("all_time", d("2026-11-19"))
    with pytest.raises(ValueError):
        follow_up_range("year", d("2026-11-19"))
