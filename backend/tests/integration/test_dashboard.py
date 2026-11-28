"""The dashboard on a small hand-made dataset with known answers.
Today is Thursday 2026-11-19, in the fourth quarter."""

from datetime import datetime

import pytest

from app.core import clock


@pytest.fixture
def data(api, at):
    org = api.org("Acme")
    jane = api.contact("Jane Park")

    def deal(name, stage, value, close_date=None, **fields):
        return api.deal(name, org["id"], stage=stage, value=value, close_date=close_date, **fields)

    # Won and lost
    deal("W1", "won", 10_000, "2026-10-01")  # first day of the quarter
    deal("W2", "won", 20_000, "2026-11-16")  # Monday this week
    deal("W3", "won", 5_000, "2026-11-19")  # today
    deal("W4", "won", 40_000, "2026-08-15")  # last quarter
    deal("W5", "won", 7_000, "2025-12-31")  # last year
    deal("W6", "won", 3_000, "2025-01-01")  # last year
    deal("W7", "won", 1_000, "2026-02-10")  # this year
    deal("W8", "won", 50_000, "2026-12-05")  # after today: not counted yet
    deal("L1", "lost", 8_000, "2026-10-20")
    deal("L2", "lost", 9_000, "2026-07-01")
    # Open
    open_new = deal("O1", "new", 38_000, "2027-02-12", main_contact_id=jane["id"])
    deal("O2", "proposal", 41_000, "2026-11-14")  # 5 days late
    deal("O3", "negotiation", 21_000, probability=90)
    deal("O4", "negotiation", 5, probability=50)
    # Follow-ups
    follow_ups = {}
    for key, day, done in [
        ("F1", "2026-11-13", False),
        ("F2", "2026-11-18", False),
        ("F3", "2026-11-19", False),
        ("F4", "2026-11-22", False),
        ("F5", "2026-11-23", False),
        ("F6", "2026-12-31", False),
        ("F7", "2027-01-05", False),
        ("F8", "2026-11-10", True),
    ]:
        follow_ups[key] = api.activity(
            key, contact_id=jane["id"], follow_up_date=day, follow_up_done=done, occurred_at=at(days=-1)
        )
    return {"jane": jane, "o1": open_new, "follow_ups": follow_ups}


def dash(api, period="qtd", follow_ups="week"):
    return api.get(f"/dashboard?period={period}&follow_ups={follow_ups}")


@pytest.mark.parametrize(
    "period, start, end, revenue, won, lost, rate",
    [
        ("qtd", "2026-10-01", "2026-11-19", 35_000, 3, 1, 75),
        ("ytd", "2026-01-01", "2026-11-19", 76_000, 5, 2, 71),  # 5 of 7 is 71.4%
        ("last_quarter", "2026-07-01", "2026-09-30", 40_000, 1, 1, 50),
        ("last_year", "2025-01-01", "2025-12-31", 10_000, 2, 0, 100),
    ],
)
def test_won_figures_for_each_period(api, data, period, start, end, revenue, won, lost, rate):
    body = dash(api, period)
    assert (body["period"]["start"], body["period"]["end"]) == (start, end)
    assert body["won"] == {"revenue": revenue, "deals_won": won, "deals_lost": lost, "win_rate": rate}


def test_no_win_rate_when_nothing_closed(api):
    assert dash(api)["won"] == {"revenue": 0, "deals_won": 0, "deals_lost": 0, "win_rate": None}


def test_week_buckets_with_nothing_after_today(api, data):
    body = dash(api, "qtd")
    buckets = body["buckets"]
    assert body["period"]["bucket"] == "week"
    assert len(buckets) == 14
    assert buckets[0] == {
        "start": "2026-10-01",
        "end": "2026-10-04",
        "label": "10-01",
        "revenue_running": 10_000,
        "deals_won": 1,
    }
    assert (buckets[1]["revenue_running"], buckets[1]["deals_won"]) == (10_000, 0)
    assert (buckets[3]["revenue_running"], buckets[3]["deals_won"]) == (10_000, 0)  # L1 is lost, not won
    # This week, up to today
    assert buckets[7]["label"] == "11-16"
    assert (buckets[7]["revenue_running"], buckets[7]["deals_won"]) == (35_000, 2)
    # After today: no point and no bar, even with W8 dated in December.
    for bucket in buckets[8:]:
        assert (bucket["revenue_running"], bucket["deals_won"]) == (None, None)


def test_month_buckets(api, data):
    buckets = dash(api, "ytd")["buckets"]
    running = [b["revenue_running"] for b in buckets]
    assert running == [0, 1_000, 1_000, 1_000, 1_000, 1_000, 1_000, 41_000, 41_000, 51_000, 76_000, None]
    assert [b["deals_won"] for b in buckets][:11] == [0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 2]
    assert buckets[0]["label"] == "2026-01"
    last_year = dash(api, "last_year")["buckets"]
    assert [b["revenue_running"] for b in last_year][-1] == 10_000
    assert all(b["revenue_running"] is not None for b in last_year)


def test_open_figures_and_the_funnel(api, data):
    body = dash(api)
    # 38,000 + 41,000 + 21,000 + 5; expected 3,800 + 20,500 + 18,900 + 2.5, rounded once
    assert body["open"] == {"value": 100_005, "count": 4, "expected_revenue": 43_203, "late": 1}
    assert body["funnel"] == [
        {"stage": "new", "probability": 10, "count": 1, "value": 38_000, "expected_revenue": 3_800},
        {"stage": "qualified", "probability": 25, "count": 0, "value": 0, "expected_revenue": 0},
        {"stage": "proposal", "probability": 50, "count": 1, "value": 41_000, "expected_revenue": 20_500},
        {"stage": "negotiation", "probability": 75, "count": 2, "value": 21_005, "expected_revenue": 18_903},
    ]


def names(items):
    return [i["description"] for i in items]


def test_follow_ups_for_each_range(api, data):
    week = dash(api, follow_ups="week")["follow_ups"]
    assert (week["range_end"], week["label"]) == ("2026-11-22", "Due by Sunday")
    assert names(week["overdue"]) == ["F1", "F2"]
    assert [i["days_overdue"] for i in week["overdue"]] == [6, 1]
    assert names(week["upcoming"]) == ["F3", "F4"]
    assert week["upcoming"][0]["days_overdue"] is None
    assert week["upcoming"][0]["contact"] == {"id": data["jane"]["id"], "name": "Jane Park"}

    month = dash(api, follow_ups="month")["follow_ups"]
    assert (month["range_end"], month["label"]) == ("2026-11-30", "Due by month end")
    assert names(month["overdue"]) == ["F1", "F2"]
    assert names(month["upcoming"]) == ["F3", "F4", "F5"]

    quarter = dash(api, follow_ups="quarter")["follow_ups"]
    assert (quarter["range_end"], quarter["label"]) == ("2026-12-31", "Due by quarter end")
    assert names(quarter["upcoming"]) == ["F3", "F4", "F5", "F6"]


def test_follow_ups_on_a_sunday(api, data):
    clock.freeze_at(datetime(2026, 11, 22, 10, 0))
    week = dash(api, follow_ups="week")["follow_ups"]
    assert week["range_end"] == "2026-11-22"
    assert names(week["overdue"]) == ["F1", "F2", "F3"]
    assert names(week["upcoming"]) == ["F4"]


def test_marking_a_follow_up_done_takes_it_off(api, data):
    f1 = data["follow_ups"]["F1"]
    api.patch(f"/activities/{f1['id']}", {"follow_up_done": True})
    assert names(dash(api)["follow_ups"]["overdue"]) == ["F2"]


def test_a_follow_up_on_a_deal_names_the_deal(api, data):
    api.activity("Send the quote", deal_id=data["o1"]["id"], follow_up_date="2026-11-20")
    item = next(i for i in dash(api)["follow_ups"]["upcoming"] if i["description"] == "Send the quote")
    assert item["deal"] == {"id": data["o1"]["id"], "name": "O1"}
    assert item["contact"] is None


def test_recent_activity(api, at):
    deal = api.deal("Acme renewal")
    contact = api.contact("Jane Park")
    for i in range(11):
        api.activity(f"Note {i}", contact_id=contact["id"], occurred_at=at(days=-(11 - i)))
    api.activity("Planned call", deal_id=deal["id"], occurred_at=at(days=2))  # after now
    api.move(deal["id"], "proposal")  # at now

    recent = dash(api)["recent_activity"]
    assert len(recent) == 10
    assert recent[0]["kind"] == "stage_change"
    assert (recent[0]["from_stage"], recent[0]["to_stage"]) == ("new", "proposal")
    assert recent[0]["deal"] == {"id": deal["id"], "name": "Acme renewal"}
    assert [e["description"] for e in recent[1:]] == [f"Note {i}" for i in range(10, 1, -1)]
    assert [e["at"] for e in recent] == sorted((e["at"] for e in recent), reverse=True)


def test_marking_a_deal_won_changes_the_figures(api, data):
    before = dash(api)
    result = api.move(data["o1"]["id"], "won")
    assert result["effects"]["contact_now_customer"] == {"id": data["jane"]["id"], "name": "Jane Park"}
    after = dash(api)
    assert after["won"]["revenue"] == before["won"]["revenue"] + 38_000
    assert after["won"]["deals_won"] == before["won"]["deals_won"] + 1
    assert after["open"]["value"] == before["open"]["value"] - 38_000
    assert after["open"]["count"] == before["open"]["count"] - 1
    assert after["buckets"][7]["deals_won"] == 3
    assert after["recent_activity"][0]["to_stage"] == "won"
