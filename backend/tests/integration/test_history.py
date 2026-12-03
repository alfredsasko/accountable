"""records.md: each organization, contact and deal page lists its history, every
save that changed it, newest first, with who and which fields, then who added it."""

from datetime import timedelta

import pytest
from sqlalchemy import func, select

from app.core import clock
from app.seed.generate import TEAM
from app.tables import changes, users
from tests.integration.conftest import ALEX, JANE, NOW, SAM, who, z


def later(minutes: int) -> str:
    """Moves the frozen clock on, and returns the new time as the API writes it."""
    clock.freeze_at(NOW + timedelta(minutes=minutes))
    return z(NOW + timedelta(minutes=minutes))


def added(person=JANE, at: str | None = None) -> dict:
    return {"action": "added", "at": at or z(NOW), "by": who(person), "fields": []}


def changed(fields: list[str], person=JANE, at: str | None = None) -> dict:
    return {"action": "changed", "at": at or z(NOW), "by": who(person), "fields": fields}


def history_rows(api, kind: str, record_id: int) -> int:
    with api.client.app.state.engine.connect() as conn:
        return conn.execute(
            select(func.count()).where(changes.c.record_type == kind, changes.c.record_id == record_id)
        ).scalar_one()


def test_a_new_record_has_only_who_added_it(api):
    org = api.org()
    assert api.get(f"/organizations/{org['id']}/history") == [added()]


def test_each_save_lists_the_fields_it_changed_in_the_forms_order_newest_first(api):
    org = api.org(website="halden.example")
    first = later(10)
    api.as_person(SAM).patch(f"/organizations/{org['id']}", {"notes": "Met at the fair", "website": "halden.com"})
    second = later(20)
    api.as_person(ALEX).patch(f"/organizations/{org['id']}", {"industry": "Logistics"})
    assert api.get(f"/organizations/{org['id']}/history") == [
        changed(["industry"], ALEX, second),
        changed(["website", "notes"], SAM, first),
        added(),
    ]
    assert api.get(f"/organizations/{org['id']}")["updated_by"] == who(ALEX)


def test_a_save_that_changes_nothing_leaves_no_entry_and_keeps_who_last_changed_it(api):
    org = api.org(industry="Logistics")
    contact = api.contact(phone="555 0100")
    later(10)
    api.as_person(SAM).patch(f"/organizations/{org['id']}", {"name": "Halden Freight", "industry": "Logistics"})
    api.as_person(SAM).patch(f"/contacts/{contact['id']}", {"phone": "555 0100"})
    assert api.get(f"/organizations/{org['id']}/history") == [added()]
    assert api.get(f"/contacts/{contact['id']}/history") == [added()]
    saved = api.get(f"/organizations/{org['id']}")
    assert (saved["updated_by"], saved["updated_at"]) == (who(JANE), z(NOW))


def test_a_contacts_changes(api):
    contact = api.contact()
    org = api.org()
    at = later(5)
    api.as_person(SAM).patch(
        f"/contacts/{contact['id']}", {"status": "qualified", "phone": "555 0100", "organization_id": org["id"]}
    )
    assert api.get(f"/contacts/{contact['id']}/history") == [
        changed(["phone", "organization_id", "status"], SAM, at),
        added(),
    ]


def test_a_board_move_is_one_entry_and_a_move_within_a_column_none(api):
    deal = api.deal()
    other = api.deal("Depot scanners")
    at = later(5)
    api.as_person(SAM).move(deal["id"], "qualified")
    api.as_person(SAM).move(other["id"], "qualified")
    later(10)
    api.as_person(ALEX).move(deal["id"], "qualified", index=1)
    assert api.get(f"/deals/{deal['id']}/history") == [changed(["stage", "probability"], SAM, at), added()]


def test_a_deal_save_is_one_entry_and_winning_changes_the_contact_as_that_person(api):
    contact = api.contact()
    deal = api.deal(main_contact_id=contact["id"])
    at = later(5)
    api.as_person(SAM).patch(f"/deals/{deal['id']}", {"stage": "won", "value": 12_000, "name": "Fleet pilot"})
    assert api.get(f"/deals/{deal['id']}/history") == [
        changed(["stage", "value", "probability", "close_date"], SAM, at),
        added(),
    ]
    assert api.get(f"/contacts/{contact['id']}/history") == [changed(["status"], SAM, at), added()]


def test_unlinking_on_a_delete_is_a_change_by_the_person_who_deleted(api):
    org = api.org()
    contact = api.contact(organization_id=org["id"])
    deal = api.deal(organization_id=org["id"], main_contact_id=contact["id"])
    at = later(5)
    api.as_person(SAM).delete(f"/contacts/{contact['id']}")
    assert api.get(f"/deals/{deal['id']}/history") == [changed(["main_contact_id"], SAM, at), added()]

    other = api.contact("Dev Raman", organization_id=org["id"])
    at = later(10)
    api.as_person(ALEX).delete(f"/organizations/{org['id']}")
    assert api.get(f"/deals/{deal['id']}/history")[0] == changed(["organization_id"], ALEX, at)
    assert api.get(f"/contacts/{other['id']}/history")[0] == changed(["organization_id"], ALEX, at)


def test_a_deleted_records_history_goes_with_it(api):
    org = api.org()
    contact = api.contact()
    deal = api.deal(organization_id=org["id"])
    api.patch(f"/organizations/{org['id']}", {"notes": "Busy"})
    api.patch(f"/contacts/{contact['id']}", {"phone": "555 0100"})
    api.patch(f"/deals/{deal['id']}", {"value": 20_000})
    for path in (f"/deals/{deal['id']}", f"/contacts/{contact['id']}", f"/organizations/{org['id']}"):
        api.delete(path)
    assert [
        history_rows(api, kind, record["id"])
        for kind, record in (("organization", org), ("contact", contact), ("deal", deal))
    ] == [0, 0, 0]


@pytest.mark.parametrize(
    ("path", "what"), [("organizations", "Organization"), ("contacts", "Contact"), ("deals", "Deal")]
)
def test_an_unknown_record_has_no_history(api, path, what):
    assert api.get(f"/{path}/999/history", status=404) == {"detail": f"{what} not found"}


def test_sample_records_are_added_changed_and_moved_by_the_made_up_teammates(sample_api):
    names = {t.id: t.name or t.email for t in TEAM}
    by_team = lambda person: person is not None and names.get(person["id"]) == person["name"]
    for path in ("/organizations", "/contacts", "/deals"):
        records = sample_api.get(path)
        assert all(by_team(r["created_by"]) and by_team(r["updated_by"]) for r in records), path
    deal = next(d for d in sample_api.get("/deals") if d["stage"] == "won")
    history = sample_api.get(f"/deals/{deal['id']}/history")
    assert history[-1]["action"] == "added" and by_team(history[-1]["by"])
    moves = [e for e in history if "stage" in e["fields"]]
    timeline = [e for e in sample_api.get(f"/deals/{deal['id']}/timeline") if e["kind"] == "stage_change"]
    assert [(e["at"], e["by"]) for e in moves] == [(e["at"], e["created_by"]) for e in timeline]
    assert all(by_team(e["created_by"]) for e in timeline)


def test_a_reset_keeps_one_of_each_teammate(sample_api):
    sample_api.post("/test/reset", status=200)
    with sample_api.client.app.state.engine.connect() as conn:
        count = conn.execute(select(func.count()).where(users.c.id.in_([t.id for t in TEAM]))).scalar_one()
    assert count == len(TEAM)
