from tests.integration.conftest import ALEX, JANE, SAM, who


def test_create_update_and_delete(api):
    contact = api.contact("Jane Park")
    activity = api.activity(
        "Talked through rollout dates",
        type="call",
        contact_id=contact["id"],
        occurred_at="2026-11-19T11:42:00Z",
        follow_up_date="2026-11-24",
    )
    assert activity["type"] == "call"
    assert activity["occurred_at"] == "2026-11-19T11:42:00Z"
    assert activity["contact"] == {"id": contact["id"], "name": "Jane Park"}
    assert activity["deal"] is None
    assert activity["follow_up_done"] is False

    updated = api.patch(f"/activities/{activity['id']}", {"description": "Rollout dates agreed", "type": "email"})
    assert (updated["description"], updated["type"]) == ("Rollout dates agreed", "email")
    assert updated["follow_up_date"] == "2026-11-24"

    api.delete(f"/activities/{activity['id']}")
    assert api.get(f"/contacts/{contact['id']}/timeline") == []


def test_type_starts_as_note_and_when_starts_as_now(api, at):
    contact = api.contact()
    activity = api.activity("A note", contact_id=contact["id"])
    assert activity["type"] == "note"
    assert activity["occurred_at"] == at()


def test_it_needs_a_description_and_one_contact_or_deal(api):
    contact = api.contact()
    deal = api.deal()
    assert api.post("/activities", {"contact_id": contact["id"]}, status=422)["errors"] == {
        "description": "Description is required."
    }
    assert "related" in api.post("/activities", {"description": "x"}, status=422)["errors"]
    both = {"description": "x", "contact_id": contact["id"], "deal_id": deal["id"]}
    assert "related" in api.post("/activities", both, status=422)["errors"]
    assert api.post("/activities", {"description": "x", "deal_id": 999}, status=422)["errors"] == {
        "deal_id": "That deal doesn't exist."
    }


def test_done_needs_a_follow_up_date_and_can_be_undone(api):
    contact = api.contact()
    message = {"follow_up_done": "Add a follow-up date before marking it done."}
    assert (
        api.post("/activities", {"description": "x", "contact_id": contact["id"], "follow_up_done": True}, status=422)[
            "errors"
        ]
        == message
    )

    plain = api.activity("No follow-up", contact_id=contact["id"])
    assert api.patch(f"/activities/{plain['id']}", {"follow_up_done": True}, status=422)["errors"] == message

    task = api.activity("Send the quote", contact_id=contact["id"], follow_up_date="2026-11-20")
    assert api.patch(f"/activities/{task['id']}", {"follow_up_done": True})["follow_up_done"] is True
    assert api.patch(f"/activities/{task['id']}", {"follow_up_done": False})["follow_up_done"] is False
    # Taking the date away also takes "done" away.
    api.patch(f"/activities/{task['id']}", {"follow_up_done": True})
    cleared = api.patch(f"/activities/{task['id']}", {"follow_up_date": None})
    assert (cleared["follow_up_date"], cleared["follow_up_done"]) == (None, False)


def test_a_deals_timeline_merges_activities_and_stage_changes_newest_first(api, at):
    deal = api.deal("Acme renewal")
    api.activity("First call", deal_id=deal["id"], occurred_at=at(days=-9))
    api.move(deal["id"], "qualified")  # recorded at now
    api.activity("Later note", deal_id=deal["id"], occurred_at=at(hours=1))
    api.activity("Earlier note", deal_id=deal["id"], occurred_at=at(days=-4))

    timeline = api.get(f"/deals/{deal['id']}/timeline")
    assert [(e["kind"], e.get("description") or e["to_stage"]) for e in timeline] == [
        ("activity", "Later note"),
        ("stage_change", "qualified"),
        ("activity", "Earlier note"),
        ("activity", "First call"),
    ]
    change = timeline[1]
    assert (change["from_stage"], change["to_stage"], change["at"]) == ("new", "qualified", at())
    assert all(e["deal"] == {"id": deal["id"], "name": "Acme renewal"} for e in timeline)


def test_a_contacts_timeline_includes_their_deals_entries_labeled_with_the_deal(api):
    jane = api.contact("Jane Park")
    deal = api.deal("Acme renewal", main_contact_id=jane["id"])
    api.activity("Own note", contact_id=jane["id"], occurred_at="2026-11-01T09:00:00Z")
    api.activity("Deal call", deal_id=deal["id"], occurred_at="2026-11-02T09:00:00Z")
    api.move(deal["id"], "proposal")

    timeline = api.get(f"/contacts/{jane['id']}/timeline")
    assert [e["kind"] for e in timeline] == ["stage_change", "activity", "activity"]
    assert timeline[0]["deal"] == {"id": deal["id"], "name": "Acme renewal"}
    assert timeline[1]["description"] == "Deal call"
    assert timeline[1]["deal"] == {"id": deal["id"], "name": "Acme renewal"}
    assert timeline[2]["description"] == "Own note"
    assert timeline[2]["deal"] is None


def test_a_contacts_own_activities_show_only_on_the_contact(api):
    jane = api.contact("Jane Park")
    deal = api.deal("Acme renewal", main_contact_id=jane["id"])
    api.activity("Own note", contact_id=jane["id"])
    assert api.get(f"/deals/{deal['id']}/timeline") == []
    other = api.contact("John Doe")
    assert api.get(f"/contacts/{other['id']}/timeline") == []


def test_changing_a_deals_main_contact_moves_its_history(api):
    jane = api.contact("Jane Park")
    john = api.contact("John Doe")
    deal = api.deal("Acme renewal", main_contact_id=jane["id"])
    api.activity("Deal call", deal_id=deal["id"])
    api.move(deal["id"], "qualified")
    api.activity("Jane's own note", contact_id=jane["id"])
    assert len(api.get(f"/contacts/{jane['id']}/timeline")) == 3

    api.patch(f"/deals/{deal['id']}", {"main_contact_id": john["id"]})
    jane_timeline = api.get(f"/contacts/{jane['id']}/timeline")
    assert [e["description"] for e in jane_timeline] == ["Jane's own note"]
    john_timeline = api.get(f"/contacts/{john['id']}/timeline")
    assert sorted(e["kind"] for e in john_timeline) == ["activity", "stage_change"]


def test_ties_are_ordered_by_id(api):
    deal = api.deal("Acme renewal")
    ids = [api.activity(f"Note {i}", deal_id=deal["id"], occurred_at="2026-11-18T10:00:00Z")["id"] for i in range(3)]
    for _ in range(3):
        timeline = api.get(f"/deals/{deal['id']}/timeline")
        assert [e["id"] for e in timeline] == list(reversed(ids))


# ---------- Who added and last changed it ----------


def test_who_added_and_last_changed_it(api):
    deal = api.deal("Fleet pilot")
    activity = api.activity("Called them", deal_id=deal["id"], follow_up_date="2026-11-24")
    assert activity["created_by"] == activity["updated_by"] == who(JANE)

    edited = api.as_person(SAM).patch(f"/activities/{activity['id']}", {"description": "Called them twice"})
    assert edited["created_by"] == who(JANE)
    assert edited["updated_by"] == who(SAM)


def test_ticking_a_follow_up_counts_as_the_persons_change(api):
    deal = api.deal("Fleet pilot")
    activity = api.activity("Called them", deal_id=deal["id"], follow_up_date="2026-11-24")
    ticked = api.as_person(SAM).patch(f"/activities/{activity['id']}", {"follow_up_done": True})
    assert ticked["follow_up_done"] is True
    assert ticked["updated_by"] == who(SAM)


def test_a_save_that_changes_nothing_keeps_who_last_changed_it(api):
    deal = api.deal("Fleet pilot")
    task = api.activity("Called them", type="call", deal_id=deal["id"], follow_up_date="2026-11-24")
    note = api.activity("Sent the deck", deal_id=deal["id"])
    # The edit form sends the type, description and follow-up date back as they were.
    # With no date, taking it away also takes "done" away, which wasn't ticked either.
    for activity, form in (
        (task, {"type": "call", "description": "Called them", "follow_up_date": "2026-11-24"}),
        (note, {"type": "note", "description": "Sent the deck", "follow_up_date": None}),
    ):
        saved = api.as_person(SAM).patch(f"/activities/{activity['id']}", form)
        assert (saved["updated_by"], saved["updated_at"]) == (who(JANE), activity["updated_at"])

    changed = api.as_person(SAM).patch(f"/activities/{task['id']}", {"type": "call", "description": "Called twice"})
    assert changed["updated_by"] == who(SAM)


def test_timelines_show_who_added_each_activity_and_who_made_each_stage_change(api):
    contact = api.contact("Mara Okafor")
    deal = api.deal("Fleet pilot", main_contact_id=contact["id"])
    api.as_person(SAM).activity("Sent the quote", deal_id=deal["id"])
    api.move(deal["id"], "qualified")
    api.as_person(ALEX).move(deal["id"], "proposal")
    for timeline in (api.get(f"/deals/{deal['id']}/timeline"), api.get(f"/contacts/{contact['id']}/timeline")):
        activity = next(e for e in timeline if e["kind"] == "activity")
        assert activity["created_by"] == who(SAM)
        changes = [(e["to_stage"], e["created_by"]) for e in timeline if e["kind"] == "stage_change"]
        assert changes == [("proposal", who(ALEX)), ("qualified", who(JANE))]
