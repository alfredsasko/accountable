"""The sample data, generated on awkward dates, keeps every promise in spec 1.6."""

from collections import Counter
from datetime import UTC, date, datetime, timedelta
from itertools import pairwise

import pytest

from app.dashboard.periods import month_end, quarter_end, quarter_start
from app.deals.stages import OPEN_STAGES, USUAL_PROBABILITY, is_late
from app.history.service import SHOWN
from app.seed.generate import TEAM, generate
from app.testing import PEOPLE

DATES = [
    "2026-11-19",
    "2026-10-01",  # first day of a quarter
    "2026-12-31",
    "2027-01-01",
    "2026-11-22",  # a Sunday
    "2026-11-23",  # a Monday
    "2026-03-31",
    "2028-02-29",
]


def at(day: str, hour: int = 14, minute: int = 30) -> datetime:
    """A local time on the day, as the app's clock gives it."""
    return datetime.combine(date.fromisoformat(day), datetime.min.time()).replace(hour=hour, minute=minute).astimezone()


def local_date(moment: datetime) -> date:
    return moment.astimezone().date()


@pytest.fixture(params=DATES)
def case(request):
    now = at(request.param)
    return now.astimezone(UTC), now.date(), generate(now)


def test_the_counts(case):
    _, _, data = case
    assert len(data["organizations"]) == 25
    assert len(data["contacts"]) == 80
    assert len(data["deals"]) == 140
    assert len(data["activities"]) == 350
    assert len({o["industry"] for o in data["organizations"]}) == 7
    assert sum(1 for c in data["contacts"] if c["organization_id"] is None) == 5
    stages = Counter(d["stage"] for d in data["deals"])
    assert stages == {"won": 70, "lost": 30, "new": 13, "qualified": 11, "proposal": 9, "negotiation": 7}
    on_deals = sum(1 for a in data["activities"] if a["deal_id"])
    assert on_deals == 210


def test_every_status_and_stage_appears(case):
    _, _, data = case
    assert {c["status"] for c in data["contacts"]} == {"lead", "qualified", "customer"}
    assert {d["stage"] for d in data["deals"]} == set(USUAL_PROBABILITY)


def test_late_deals_and_probabilities_set_by_hand(case):
    _, today, data = case
    late = [d for d in data["deals"] if is_late(d["stage"], d["close_date"], today)]
    assert len(late) >= 3
    assert all(2 <= (today - d["close_date"]).days <= 20 for d in late)
    by_hand = [d for d in data["deals"] if d["probability"] != USUAL_PROBABILITY[d["stage"]]]
    assert len(by_hand) >= 3
    assert all(d["stage"] in OPEN_STAGES for d in by_hand)
    assert sum(1 for d in data["deals"] if d["stage"] in OPEN_STAGES and d["close_date"] is None) == 2


def test_values(case):
    _, _, data = case
    for deal in data["deals"]:
        assert 5_000 <= deal["value"] <= 90_000
        assert deal["value"] % 500 == 0


def test_won_deals_main_contacts_are_customers(case):
    _, _, data = case
    statuses = {c["id"]: c["status"] for c in data["contacts"]}
    for deal in data["deals"]:
        if deal["stage"] == "won" and deal["main_contact_id"]:
            assert statuses[deal["main_contact_id"]] == "customer"


def test_wins_in_quarter_to_date_and_every_month_of_last_year(case):
    _, today, data = case
    won = [d["close_date"] for d in data["deals"] if d["stage"] == "won"]
    assert any(quarter_start(today) <= day <= today for day in won)
    assert today in won
    for month in range(1, 13):
        assert any(day.year == today.year - 1 and day.month == month for day in won), month
    # Most weeks of this quarter so far have a win
    weeks = {day - timedelta(days=day.weekday()) for day in won if quarter_start(today) <= day <= today}
    weeks_so_far = (today - (quarter_start(today) - timedelta(days=quarter_start(today).weekday()))).days // 7 + 1
    assert len(weeks) >= weeks_so_far * 0.6


def test_dates_start_at_january_last_year_or_15_months_back(case):
    _, today, data = case
    earliest = min(d["created_at"] for d in data["deals"])
    months = today.year * 12 + today.month - 1 - 15
    fifteen_months_back = date(months // 12, months % 12 + 1, 1)
    start = min(date(today.year - 1, 1, 1), fifteen_months_back)
    assert local_date(earliest) >= start


def test_each_deals_history_runs_from_new_to_its_stage(case):
    _, _, data = case
    changes: dict[int, list[dict]] = {}
    for change in data["stage_changes"]:
        changes.setdefault(change["deal_id"], []).append(change)
    for deal in data["deals"]:
        history = sorted(changes.get(deal["id"], []), key=lambda c: (c["changed_at"], c["id"]))
        if deal["stage"] == "new":
            assert history == []
            continue
        assert history[0]["from_stage"] == "new"
        assert history[-1]["to_stage"] == deal["stage"]
        for before, after in pairwise(history):
            assert before["to_stage"] == after["from_stage"]
            assert before["changed_at"] <= after["changed_at"]
        assert history[0]["changed_at"] >= deal["created_at"]
        if deal["stage"] in ("won", "lost"):
            assert local_date(history[-1]["changed_at"]) == deal["close_date"]


def test_follow_ups(case):
    _, today, data = case
    open_dates = [a["follow_up_date"] for a in data["activities"] if a["follow_up_date"] and not a["follow_up_done"]]
    done = [a for a in data["activities"] if a["follow_up_done"]]
    assert sum(1 for day in open_dates if day < today) == 5
    assert today in open_dates
    assert len(done) == 15
    assert all(a["follow_up_date"] is not None for a in done)

    sunday = today + timedelta(days=6 - today.weekday())
    later_this_week = [day for day in open_dates if today < day <= sunday]
    later_this_month = [day for day in open_dates if sunday < day <= month_end(today)]
    later_this_quarter = [day for day in open_dates if max(sunday, month_end(today)) < day <= quarter_end(today)]
    # Where the calendar leaves room
    assert bool(later_this_week) == (sunday > today)
    assert bool(later_this_month) == (month_end(today) > sunday)
    assert bool(later_this_quarter) == (quarter_end(today) > max(sunday, month_end(today)))


def test_nothing_after_now(case):
    now, today, data = case
    for table in ("organizations", "contacts", "deals", "activities"):
        for row in data[table]:
            assert row["created_at"] <= now
            assert row["updated_at"] <= now
    for change in data["stage_changes"]:
        assert change["changed_at"] <= now
    for activity in data["activities"]:
        assert activity["occurred_at"] <= now
    for deal in data["deals"]:
        if deal["stage"] in ("won", "lost"):
            assert deal["close_date"] <= today


def test_records_are_created_before_anything_refers_to_them(case):
    _, _, data = case
    contacts = {c["id"]: c for c in data["contacts"]}
    orgs = {o["id"]: o for o in data["organizations"]}
    deals = {d["id"]: d for d in data["deals"]}
    for contact in contacts.values():
        if contact["organization_id"]:
            assert orgs[contact["organization_id"]]["created_at"] <= contact["created_at"]
    for deal in deals.values():
        assert orgs[deal["organization_id"]]["created_at"] <= deal["created_at"]
        if deal["main_contact_id"]:
            assert contacts[deal["main_contact_id"]]["created_at"] <= deal["created_at"]
    for activity in data["activities"]:
        subject = deals[activity["deal_id"]] if activity["deal_id"] else contacts[activity["contact_id"]]
        assert subject["created_at"] <= activity["occurred_at"]


def test_websites_are_made_up(case):
    _, _, data = case
    for org in data["organizations"]:
        assert org["website"] is None or org["website"].endswith(".example")
    for contact in data["contacts"]:
        assert contact["email"] is None or contact["email"].endswith(".example")


def test_the_same_date_gives_the_same_data():
    assert generate(at("2026-11-19")) == generate(at("2026-11-19"))
    # Within the same hour, too, so the end-to-end tests see the same data
    assert generate(at("2026-11-19", 14, 30)) == generate(at("2026-11-19", 14, 58))


def test_the_made_up_teammates_add_and_change_every_record(case):
    _, _, data = case
    team = {t.id for t in TEAM}
    assert {u["id"] for u in data["users"]} == team
    assert all(u["email"].endswith("@example.com") for u in data["users"])
    assert team.isdisjoint(p.id for p in PEOPLE)  # not the test sign-in's people
    authors = Counter()
    for table in ("organizations", "contacts", "deals", "activities"):
        for row in data[table]:
            assert row["created_by"] in team and row["updated_by"] in team, table
            authors[row["created_by"]] += 1
    assert set(authors) == team
    assert all(change["changed_by"] in team for change in data["stage_changes"])
    assert all(change["changed_by"] in team for change in data["changes"])


def test_each_records_last_change_is_the_newest_in_its_history(case):
    now, _, data = case
    newest: dict[tuple[str, int], dict] = {}
    for change in sorted(data["changes"], key=lambda c: c["id"]):
        assert set(change["fields"].split(",")) <= set(SHOWN[change["record_type"]])
        newest[(change["record_type"], change["record_id"])] = change
    for kind, table in (("organization", "organizations"), ("contact", "contacts"), ("deal", "deals")):
        for row in data[table]:
            change = newest.get((kind, row["id"]))
            if change is None:
                assert (row["updated_at"], row["updated_by"]) == (row["created_at"], row["created_by"])
            else:
                assert row["created_at"] < change["changed_at"] <= now
                assert (row["updated_at"], row["updated_by"]) == (change["changed_at"], change["changed_by"])
    assert [c["id"] for c in data["changes"]] == list(range(1, len(data["changes"]) + 1))
    assert data["changes"] == sorted(data["changes"], key=lambda c: c["changed_at"])


def test_every_move_on_the_board_is_in_the_deals_history_by_the_same_person(case):
    _, _, data = case
    history = {
        (c["record_type"], c["record_id"], c["changed_at"], c["changed_by"], c["fields"]) for c in data["changes"]
    }
    for move in data["stage_changes"]:
        fields = "stage,probability,close_date" if move["to_stage"] in ("won", "lost") else "stage,probability"
        assert ("deal", move["deal_id"], move["changed_at"], move["changed_by"], fields) in history


def test_won_deals_main_contacts_became_customers_in_their_history(case):
    _, _, data = case
    status_changes = {
        c["record_id"] for c in data["changes"] if c["record_type"] == "contact" and c["fields"] == "status"
    }
    won_over = {d["main_contact_id"] for d in data["deals"] if d["stage"] == "won" and d["main_contact_id"]}
    past_lead = {c["id"] for c in data["contacts"] if c["status"] != "lead"}
    assert won_over <= past_lead == status_changes


def test_a_probability_set_by_hand_comes_after_the_deals_last_move(case):
    _, _, data = case
    for deal in data["deals"]:
        if deal["stage"] in OPEN_STAGES and deal["probability"] != USUAL_PROBABILITY[deal["stage"]]:
            moves = [m["changed_at"] for m in data["stage_changes"] if m["deal_id"] == deal["id"]]
            by_hand = [
                c["changed_at"]
                for c in data["changes"]
                if (c["record_type"], c["record_id"], c["fields"]) == ("deal", deal["id"], "probability")
            ]
            assert by_hand and max(by_hand) > max(moves, default=deal["created_at"])
