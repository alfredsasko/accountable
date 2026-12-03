from tests.integration.conftest import JANE, SAM, who


def test_six_columns_in_order_with_cards_in_position_order(api):
    org = api.org()
    for name in ["C", "B", "A"]:
        api.deal(name, org["id"], stage="proposal")
    board = api.get("/pipeline")
    assert [c["stage"] for c in board["columns"]] == ["new", "qualified", "proposal", "negotiation", "won", "lost"]
    proposal = board["columns"][2]
    assert [d["name"] for d in proposal["deals"]] == ["A", "B", "C"]
    assert [d["position"] for d in proposal["deals"]] == [0, 1, 2]
    assert board["quarter_start"] == "2026-10-01"


def test_won_and_lost_show_this_quarter_only(api):
    org = api.org()
    api.deal("Won this quarter", org["id"], stage="won", close_date="2026-10-01", value=1_000)
    api.deal("Won today", org["id"], stage="won", value=2_000)
    api.deal("Won last quarter", org["id"], stage="won", close_date="2026-09-30", value=50_000)
    api.deal("Lost this quarter", org["id"], stage="lost", close_date="2026-11-05", value=3_000)
    api.deal("Lost last year", org["id"], stage="lost", close_date="2025-11-05", value=7_000)
    board = api.get("/pipeline")
    won, lost = board["columns"][4], board["columns"][5]
    assert sorted(d["name"] for d in won["deals"]) == ["Won this quarter", "Won today"]
    assert (won["count"], won["value"]) == (2, 3_000)
    assert [d["name"] for d in lost["deals"]] == ["Lost this quarter"]
    assert (lost["count"], lost["value"]) == (1, 3_000)


def test_board_totals_count_open_deals_only(api):
    org = api.org()
    api.deal("New", org["id"], stage="new", value=38_000)
    api.deal("Negotiation", org["id"], stage="negotiation", value=21_000, probability=90)
    api.deal("Proposal", org["id"], stage="proposal", value=5, probability=50)
    api.deal("Won", org["id"], stage="won", value=99_000)
    api.deal("Lost", org["id"], stage="lost", value=88_000)
    summary = api.get("/pipeline")["summary"]
    assert summary["open_value"] == 59_005
    assert summary["open_count"] == 3
    # 38,000 x 10% + 21,000 x 90% + 5 x 50% = 3,800 + 18,900 + 2.5, rounded once
    assert summary["expected_revenue"] == 22_703
    new_column = api.get("/pipeline")["columns"][0]
    assert (new_column["count"], new_column["value"], new_column["expected_revenue"]) == (1, 38_000, 3_800)


def test_the_late_count(api):
    org = api.org()
    api.deal("Late", org["id"], stage="proposal", close_date="2026-11-14")
    api.deal("Also late", org["id"], stage="new", close_date="2026-01-01")
    api.deal("Due today", org["id"], stage="proposal", close_date="2026-11-19")
    api.deal("No date", org["id"], stage="proposal")
    api.deal("Won long ago", org["id"], stage="won", close_date="2026-01-01")
    assert api.get("/pipeline")["summary"]["late"] == 2


# ---------- Who last changed a moved deal ----------


def test_a_move_to_another_stage_counts_as_the_persons_change(api):
    contact = api.contact("Mara Okafor")
    deal = api.deal("Fleet pilot", main_contact_id=contact["id"], stage="negotiation")
    moved = api.as_person(SAM).move(deal["id"], "won")
    assert moved["deal"]["updated_by"] == who(SAM)
    assert moved["deal"]["created_by"] == who(JANE)
    assert api.get(f"/contacts/{contact['id']}")["updated_by"] == who(SAM)
    card = next(c for c in api.get("/pipeline")["columns"] if c["stage"] == "won")["deals"][0]
    assert card["updated_by"] == who(SAM)
