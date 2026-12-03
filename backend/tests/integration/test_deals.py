from tests.integration.conftest import JANE, SAM, who


def stage_changes(api, deal_id):
    return [e for e in api.get(f"/deals/{deal_id}/timeline") if e["kind"] == "stage_change"]


def column(api, stage):
    board = api.get("/pipeline")
    return [d["name"] for d in next(c for c in board["columns"] if c["stage"] == stage)["deals"]]


# ---------- Create, read, update ----------


def test_create_and_read(api):
    org = api.org("Halden Freight")
    contact = api.contact("Mara Okafor", organization_id=org["id"])
    deal = api.deal("Fleet pilot", org["id"], main_contact_id=contact["id"], value=38_000, close_date="2027-02-12")
    assert deal["stage"] == "new"
    assert deal["probability"] == 10
    assert deal["organization"] == {"id": org["id"], "name": "Halden Freight"}
    assert deal["main_contact"] == {"id": contact["id"], "name": "Mara Okafor"}
    assert deal["expected_revenue"] == 3_800
    assert deal["days_late"] is None
    assert deal["set_by_hand"] is False
    assert deal["created_at"] == deal["updated_at"]
    assert api.get(f"/deals/{deal['id']}")["close_date"] == "2027-02-12"


def test_required_fields(api):
    body = api.post("/deals", {}, status=422)
    assert body["errors"] == {
        "name": "Name is required.",
        "organization_id": "Organization is required.",
        "value": "Value is required.",
    }
    org = api.org()
    body = api.post("/deals", {"name": "X", "organization_id": None, "value": 1}, status=422)
    assert body["errors"] == {"organization_id": "Choose an organization."}
    deal = api.deal("Y", org["id"])
    for field in ("name", "organization_id", "value", "stage"):
        assert field in api.patch(f"/deals/{deal['id']}", {field: None}, status=422)["errors"]


def test_value_and_probability_limits(api):
    org = api.org()
    base = {"name": "X", "organization_id": org["id"]}
    assert api.post("/deals", {**base, "value": -1}, status=422)["errors"] == {"value": "Enter 0 or more."}
    assert api.post("/deals", {**base, "value": 10.5}, status=422)["errors"] == {"value": "Enter a whole number."}
    assert api.post("/deals", {**base, "value": "100"}, status=422)["errors"] == {"value": "Enter a whole number."}
    assert api.post("/deals", {**base, "value": 0})["value"] == 0
    # The most Postgres's integer column holds, which SQLite would go past.
    biggest = api.post("/deals", {**base, "value": 2_147_483_647})
    assert biggest["value"] == 2_147_483_647
    too_big = {"value": "Enter 2,147,483,647 or less."}
    assert api.post("/deals", {**base, "value": 2_147_483_648}, status=422)["errors"] == too_big
    assert api.patch(f"/deals/{biggest['id']}", {"value": 2_147_483_648}, status=422)["errors"] == too_big
    assert api.post("/deals", {**base, "value": 1, "probability": 101}, status=422)["errors"] == {
        "probability": "Enter 100 or less."
    }
    assert api.post("/deals", {**base, "value": 1, "probability": -1}, status=422)["errors"] == {
        "probability": "Enter 0 or more."
    }
    assert api.post("/deals", {**base, "value": 1, "probability": 0})["probability"] == 0
    assert api.post("/deals", {**base, "value": 1, "probability": 100})["probability"] == 100


def test_links_to_missing_records_are_refused(api):
    org = api.org()
    body = api.post("/deals", {"name": "X", "organization_id": 999, "value": 1}, status=422)
    assert body["errors"] == {"organization_id": "That organization doesn't exist."}
    body = api.post(
        "/deals", {"name": "X", "organization_id": org["id"], "main_contact_id": 999, "value": 1}, status=422
    )
    assert body["errors"] == {"main_contact_id": "That contact doesn't exist."}
    deal = api.deal("Y", org["id"])
    assert api.patch(f"/deals/{deal['id']}", {"main_contact_id": 999}, status=422)["errors"] == {
        "main_contact_id": "That contact doesn't exist."
    }


def test_an_edit_keeps_the_fields_not_sent(api):
    deal = api.deal("Fleet pilot", value=38_000, close_date="2027-02-12")
    updated = api.patch(f"/deals/{deal['id']}", {"name": "Fleet pilot, phase 1"})
    assert updated["name"] == "Fleet pilot, phase 1"
    assert (updated["value"], updated["close_date"]) == (38_000, "2027-02-12")
    assert updated["updated_at"] >= deal["updated_at"]


# ---------- Stage changes ----------


def test_a_stage_change_does_all_four_things(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", stage="negotiation", main_contact_id=contact["id"], close_date="2026-12-15")
    result = api.move(deal["id"], "won")
    moved = result["deal"]
    # 1. the usual probability
    assert moved["probability"] == 100
    # 2. a stage change is recorded
    [change] = stage_changes(api, deal["id"])
    assert (change["from_stage"], change["to_stage"]) == ("negotiation", "won")
    # 3. the close date is today
    assert moved["close_date"] == "2026-11-19"
    # 4. the main contact is now a customer
    assert api.get(f"/contacts/{contact['id']}")["status"] == "customer"
    assert result["effects"] == {
        "close_date_set": True,
        "contact_now_customer": {"id": contact["id"], "name": "Jane Park"},
    }


def test_moving_to_an_open_stage(api):
    deal = api.deal("Acme renewal", close_date="2026-12-15")
    result = api.move(deal["id"], "proposal")
    assert result["deal"]["probability"] == 50
    assert result["deal"]["close_date"] == "2026-12-15"
    assert result["effects"] == {"close_date_set": False, "contact_now_customer": None}


def test_lost_sets_the_close_date_but_not_the_customer(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", stage="proposal", main_contact_id=contact["id"])
    result = api.move(deal["id"], "lost")
    assert result["deal"]["probability"] == 0
    assert result["deal"]["close_date"] == "2026-11-19"
    assert result["effects"] == {"close_date_set": True, "contact_now_customer": None}
    assert api.get(f"/contacts/{contact['id']}")["status"] == "lead"


def test_a_contact_already_a_customer_and_a_deal_with_no_contact(api):
    customer = api.contact("Already", status="customer")
    deal = api.deal("Repeat order", main_contact_id=customer["id"])
    assert api.move(deal["id"], "won")["effects"]["contact_now_customer"] is None
    alone = api.deal("No contact")
    assert api.move(alone["id"], "won")["effects"] == {"close_date_set": True, "contact_now_customer": None}


def test_a_move_within_a_column_changes_only_the_position(api):
    org = api.org()
    a = api.deal("A", org["id"], stage="proposal", probability=40)
    api.deal("B", org["id"], stage="proposal")
    result = api.move(a["id"], "proposal", 1)
    assert result["deal"]["probability"] == 40
    assert result["deal"]["stage"] == "proposal"
    assert result["effects"] == {"close_date_set": False, "contact_now_customer": None}
    assert stage_changes(api, a["id"]) == []
    assert column(api, "proposal") == ["B", "A"]


def test_positions_after_moves_to_the_top_middle_and_end(api):
    org = api.org()
    for name in ["D", "C", "B", "A"]:  # each new deal goes to the top
        api.deal(name, org["id"], stage="qualified")
    assert column(api, "qualified") == ["A", "B", "C", "D"]
    x = api.deal("X", org["id"])

    api.move(x["id"], "qualified", 2)  # the middle
    assert column(api, "qualified") == ["A", "B", "X", "C", "D"]
    api.move(x["id"], "qualified", 0)  # the top
    assert column(api, "qualified") == ["X", "A", "B", "C", "D"]
    api.move(x["id"], "qualified", 4)  # the end
    assert column(api, "qualified") == ["A", "B", "C", "D", "X"]
    api.move(x["id"], "qualified", 99)  # past the end
    assert column(api, "qualified") == ["A", "B", "C", "D", "X"]
    positions = [d["position"] for d in api.get("/pipeline")["columns"][1]["deals"]]
    assert positions == [0, 1, 2, 3, 4]


def test_new_deals_and_stage_changes_elsewhere_go_to_the_top(api):
    org = api.org()
    api.deal("Old", org["id"], stage="proposal")
    moved = api.deal("Moved", org["id"])
    api.patch(f"/deals/{moved['id']}", {"stage": "proposal"})
    assert column(api, "proposal") == ["Moved", "Old"]


def test_the_won_index_counts_only_this_quarters_cards(api):
    org = api.org()
    # Older wins, hidden from the board. Made first, so they end up at the bottom.
    for name in ["Old 2", "Old 1"]:
        api.deal(name, org["id"], stage="won", close_date="2026-03-01")
    # This quarter's wins, shown on the board.
    for name in ["Q2", "Q1"]:
        api.deal(name, org["id"], stage="won", close_date="2026-11-02")
    # A hidden win in between the shown ones.
    hidden = api.deal("Old middle", org["id"], stage="won", close_date="2025-06-01")
    api.move(hidden["id"], "won", 1)
    assert column(api, "won") == ["Q1", "Q2"]

    x = api.deal("X", org["id"], stage="negotiation")
    api.move(x["id"], "won", 1)  # between Q1 and Q2 on the board
    assert column(api, "won") == ["Q1", "X", "Q2"]

    y = api.deal("Y", org["id"], stage="negotiation")
    api.move(y["id"], "won", 3)  # after the last card shown
    assert column(api, "won") == ["Q1", "X", "Q2", "Y"]
    # In the full stage, Y sits just after Q2 and before the hidden older wins.
    full = sorted((d for d in api.get("/deals") if d["stage"] == "won"), key=lambda d: d["position"])
    names = [d["name"] for d in full]
    assert names.index("Y") == names.index("Q2") + 1
    assert names.index("Old 1") > names.index("Y")


def test_a_probability_set_by_hand_survives_edits_and_moves_in_its_column(api):
    org = api.org()
    deal = api.deal("Store sensors", org["id"], stage="qualified", probability=35)
    assert deal["set_by_hand"] is True
    edited = api.patch(f"/deals/{deal['id']}", {"name": "Store traffic sensors", "value": 26_000})
    assert edited["probability"] == 35
    api.deal("Other", org["id"], stage="qualified")
    assert api.move(deal["id"], "qualified", 1)["deal"]["probability"] == 35
    reset = api.move(deal["id"], "proposal")["deal"]
    assert reset["probability"] == 50
    assert reset["set_by_hand"] is False


def test_patch_with_a_stage_and_a_probability_keeps_the_saved_probability(api):
    deal = api.deal("Kiln monitoring", stage="qualified")
    updated = api.patch(f"/deals/{deal['id']}", {"stage": "proposal", "probability": 40})
    assert (updated["stage"], updated["probability"], updated["set_by_hand"]) == ("proposal", 40, True)
    [change] = stage_changes(api, deal["id"])
    assert (change["from_stage"], change["to_stage"]) == ("qualified", "proposal")


def test_patch_with_a_stage_sets_the_close_date_and_customer(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", stage="negotiation", main_contact_id=contact["id"], close_date="2026-12-01")
    updated = api.patch(f"/deals/{deal['id']}", {"stage": "won"})
    assert (updated["close_date"], updated["probability"]) == ("2026-11-19", 100)
    assert api.get(f"/contacts/{contact['id']}")["status"] == "customer"
    # A close date sent with the stage is kept.
    other = api.deal("Other", stage="negotiation")
    assert (
        api.patch(f"/deals/{other['id']}", {"stage": "lost", "close_date": "2026-11-18"})["close_date"] == "2026-11-18"
    )


def test_a_won_or_lost_deal_keeps_a_close_date(api):
    won = api.deal("Signed", stage="won", close_date="2026-11-10")
    body = api.patch(f"/deals/{won['id']}", {"close_date": None}, status=422)
    assert body["errors"] == {"close_date": "A won or lost deal needs a close date."}
    assert api.get(f"/deals/{won['id']}")["close_date"] == "2026-11-10"
    # Moving to Won or Lost with no close date is refused too, and nothing changes.
    open_deal = api.deal("Still open", stage="negotiation", close_date="2026-12-01")
    for stage in ("won", "lost"):
        api.patch(f"/deals/{open_deal['id']}", {"stage": stage, "close_date": None}, status=422)
    after = api.get(f"/deals/{open_deal['id']}")
    assert (after["stage"], after["close_date"]) == ("negotiation", "2026-12-01")
    assert stage_changes(api, open_deal["id"]) == []
    # An open deal can still have its close date cleared.
    assert api.patch(f"/deals/{open_deal['id']}", {"close_date": None})["close_date"] is None


def test_a_new_main_contact_sent_with_won_becomes_the_customer(api):
    old = api.contact("Old Contact")
    new = api.contact("New Contact")
    deal = api.deal("Swap", stage="negotiation", main_contact_id=old["id"])
    api.patch(f"/deals/{deal['id']}", {"stage": "won", "main_contact_id": new["id"]})
    assert api.get(f"/contacts/{new['id']}")["status"] == "customer"
    assert api.get(f"/contacts/{old['id']}")["status"] == "lead"


def test_an_edit_that_changes_the_stage_returns_its_effects(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", stage="negotiation", main_contact_id=contact["id"])
    saved = api.patch(f"/deals/{deal['id']}", {"stage": "won"})
    assert saved["stage"] == "won"
    assert saved["effects"] == {
        "close_date_set": True,
        "contact_now_customer": {"id": contact["id"], "name": "Jane Park"},
    }
    # An edit with no stage change has no effects.
    renamed = api.patch(f"/deals/{deal['id']}", {"name": "Acme renewal 2027"})
    assert renamed["effects"] == {"close_date_set": False, "contact_now_customer": None}


def test_won_and_lost_probabilities_are_fixed(api):
    won = api.deal("Won deal", stage="won", probability=60)
    assert won["probability"] == 100
    assert api.patch(f"/deals/{won['id']}", {"probability": 50})["probability"] == 100
    lost = api.deal("Lost deal", stage="lost")
    assert api.patch(f"/deals/{lost['id']}", {"probability": 30})["probability"] == 0
    assert api.patch(f"/deals/{lost['id']}", {"stage": "won", "probability": 30})["probability"] == 100


def test_creating_a_deal_at_won_or_lost(api):
    contact = api.contact("Jane Park")
    won = api.deal("Signed already", stage="won", main_contact_id=contact["id"])
    assert won["close_date"] == "2026-11-19"
    assert api.get(f"/contacts/{contact['id']}")["status"] == "customer"
    assert stage_changes(api, won["id"]) == []

    dated = api.deal("Signed last week", stage="won", close_date="2026-11-12")
    assert dated["close_date"] == "2026-11-12"

    other = api.contact("John Doe")
    lost = api.deal("Lost already", stage="lost", main_contact_id=other["id"])
    assert (lost["close_date"], lost["probability"]) == ("2026-11-19", 0)
    assert api.get(f"/contacts/{other['id']}")["status"] == "lead"
    assert stage_changes(api, lost["id"]) == []


def test_reopening_a_won_deal(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", stage="won", main_contact_id=contact["id"], close_date="2026-11-10")
    result = api.move(deal["id"], "negotiation")
    reopened = result["deal"]
    # The close date stays, the contact stays a customer, the move is logged,
    # and the deal takes the stage's usual probability.
    assert reopened["close_date"] == "2026-11-10"
    assert api.get(f"/contacts/{contact['id']}")["status"] == "customer"
    assert [(c["from_stage"], c["to_stage"]) for c in stage_changes(api, deal["id"])] == [("won", "negotiation")]
    assert reopened["probability"] == 75
    assert result["effects"] == {"close_date_set": False, "contact_now_customer": None}
    # The close date can be edited, and the reopened deal is late.
    assert reopened["days_late"] == 9
    assert api.patch(f"/deals/{deal['id']}", {"close_date": "2026-12-20"})["days_late"] is None


def test_moving_between_won_and_lost_sets_the_close_date_again(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", stage="won", main_contact_id=contact["id"], close_date="2026-10-01")
    moved = api.move(deal["id"], "lost")["deal"]
    assert moved["close_date"] == "2026-11-19"
    assert api.get(f"/contacts/{contact['id']}")["status"] == "customer"


def test_the_answer_includes_its_figures(api):
    late = api.deal("Late one", stage="proposal", value=41_000, close_date="2026-11-14")
    assert (late["days_late"], late["expected_revenue"]) == (5, 20_500)
    due_today = api.deal("Due today", stage="proposal", close_date="2026-11-19")
    assert due_today["days_late"] is None
    hand = api.deal("By hand", stage="negotiation", value=21_000, probability=90)
    assert (hand["set_by_hand"], hand["expected_revenue"]) == (True, 18_900)
    rounding = api.deal("Rounding", stage="new", value=5, probability=50)
    assert rounding["expected_revenue"] == 3


def test_a_bad_move_is_refused(api):
    deal = api.deal("X")
    assert api.post(f"/deals/{deal['id']}/move", {"stage": "closed", "index": 0}, status=422)["errors"].keys() == {
        "stage"
    }
    assert api.post(f"/deals/{deal['id']}/move", {"stage": "won", "index": -1}, status=422)["errors"].keys() == {
        "index"
    }
    api.post("/deals/999/move", {"stage": "won", "index": 0}, status=404)


# ---------- Deleting ----------


def test_the_delete_preview_matches_the_delete(api):
    contact = api.contact("Jane Park")
    org = api.org("Acme")
    deal = api.deal("Acme renewal", org["id"], main_contact_id=contact["id"])
    for i in range(5):
        api.activity(f"Note {i}", deal_id=deal["id"])
    for stage in ["qualified", "proposal", "negotiation"]:
        api.move(deal["id"], stage)

    assert api.get(f"/deals/{deal['id']}/delete-preview") == {"activities": 5, "stage_changes": 3}
    api.delete(f"/deals/{deal['id']}")
    api.get(f"/deals/{deal['id']}", status=404)
    # The organization and main contact are kept, and the contact's timeline is empty.
    api.get(f"/organizations/{org['id']}")
    assert api.get(f"/contacts/{contact['id']}/timeline") == []
    with api.client.app.state.engine.connect() as conn:
        assert conn.exec_driver_sql("SELECT count(*) FROM activities").scalar() == 0
        assert conn.exec_driver_sql("SELECT count(*) FROM stage_changes").scalar() == 0


def test_foreign_keys_unlink_and_cascade_as_a_safety_net(api):
    org = api.org()
    deal = api.deal("X", org["id"])
    api.activity("Note", deal_id=deal["id"])
    api.move(deal["id"], "qualified")
    with api.client.app.state.engine.begin() as conn:
        conn.exec_driver_sql(f"DELETE FROM organizations WHERE id = {org['id']}")
        assert conn.exec_driver_sql(f"SELECT organization_id FROM deals WHERE id = {deal['id']}").scalar() is None
        conn.exec_driver_sql(f"DELETE FROM deals WHERE id = {deal['id']}")
        assert conn.exec_driver_sql("SELECT count(*) FROM activities").scalar() == 0
        assert conn.exec_driver_sql("SELECT count(*) FROM stage_changes").scalar() == 0


# ---------- Who added and last changed it ----------


def test_who_added_and_last_changed_it(api):
    deal = api.deal("Fleet pilot")
    assert deal["created_by"] == deal["updated_by"] == who(JANE)
    edited = api.as_person(SAM).patch(f"/deals/{deal['id']}", {"value": 12_000})
    assert edited["created_by"] == who(JANE)
    assert edited["updated_by"] == who(SAM)
    assert api.get("/deals")[-1]["updated_by"] == who(SAM)


def test_winning_a_deal_counts_as_a_change_to_its_contact(api):
    contact = api.contact("Mara Okafor")
    deal = api.deal("Fleet pilot", main_contact_id=contact["id"], stage="negotiation")
    saved = api.as_person(SAM).patch(f"/deals/{deal['id']}", {"stage": "won"})
    assert saved["updated_by"] == who(SAM)
    assert api.get(f"/contacts/{contact['id']}")["updated_by"] == who(SAM)
    assert api.get(f"/contacts/{contact['id']}")["created_by"] == who(JANE)


def test_a_deal_added_as_won_counts_as_a_change_to_its_contact(api):
    contact = api.contact("Mara Okafor")
    api.as_person(SAM).deal("Fleet pilot", main_contact_id=contact["id"], stage="won")
    assert api.get(f"/contacts/{contact['id']}")["updated_by"] == who(SAM)
