from tests.integration.conftest import JANE, SAM, who


def test_create_read_and_update(api):
    org = api.org("  Halden Freight  ", website="haldenfreight.example", industry="Logistics", notes="Fleet of 40")
    assert org["name"] == "Halden Freight"
    assert org["website"] == "haldenfreight.example"
    assert org["created_at"].endswith("Z")

    read = api.get(f"/organizations/{org['id']}")
    assert read["industry"] == "Logistics"
    assert read["contacts"] == [] and read["deals"] == []

    updated = api.patch(f"/organizations/{org['id']}", {"industry": "Freight", "notes": ""})
    assert updated["industry"] == "Freight"
    assert updated["notes"] is None  # empty text is stored as nothing
    assert updated["name"] == "Halden Freight"  # fields not sent are kept


def test_the_name_is_required(api):
    assert api.post("/organizations", {"website": "x.example"}, status=422) == {"errors": {"name": "Name is required."}}
    assert api.post("/organizations", {"name": "   "}, status=422) == {"errors": {"name": "Name is required."}}
    org = api.org()
    assert api.patch(f"/organizations/{org['id']}", {"name": None}, status=422) == {
        "errors": {"name": "Name is required."}
    }
    assert api.patch(f"/organizations/{org['id']}", {"name": ""}, status=422) == {
        "errors": {"name": "Name is required."}
    }


def test_the_list_counts_contacts_and_open_deals(api):
    org = api.org("Westmere Schools")
    other = api.org("Ashby Clinics")
    api.contact("Priya Nair", organization_id=org["id"])
    api.contact("Sam Okoro", organization_id=org["id"])
    api.deal("Network refresh", org["id"], value=58_000, stage="negotiation")
    api.deal("Donor CRM", org["id"], value=17_500, stage="qualified")
    api.deal("Campus Wi-Fi", org["id"], value=61_000, stage="won")
    api.deal("Old bid", org["id"], value=9_000, stage="lost")

    rows = {row["name"]: row for row in api.get("/organizations")}
    assert rows["Westmere Schools"]["contact_count"] == 2
    assert rows["Westmere Schools"]["open_deal_count"] == 2
    assert rows["Westmere Schools"]["open_value"] == 75_500
    assert (rows["Ashby Clinics"]["contact_count"], rows["Ashby Clinics"]["open_value"]) == (0, 0)
    assert other["id"] != org["id"]


def test_the_page_lists_contacts_and_deals_with_its_figures(api):
    org = api.org("Westmere Schools")
    api.contact("Priya Nair", organization_id=org["id"], job_title="IT lead", email="priya@westmere.example")
    api.deal("Network refresh", org["id"], value=58_000, stage="negotiation")
    api.deal("Campus Wi-Fi", org["id"], value=61_000, stage="won")
    api.deal("Second win", org["id"], value=4_000, stage="won")

    page = api.get(f"/organizations/{org['id']}")
    assert [c["name"] for c in page["contacts"]] == ["Priya Nair"]
    assert page["contacts"][0]["job_title"] == "IT lead"
    assert sorted(d["name"] for d in page["deals"]) == ["Campus Wi-Fi", "Network refresh", "Second win"]
    assert page["open_value"] == 58_000
    assert page["won_value"] == 65_000


def test_the_delete_preview_matches_the_delete(api):
    org = api.org("Northwind Logistics")
    contacts = [api.contact(f"Person {i}", organization_id=org["id"]) for i in range(4)]
    deals = [api.deal(f"Deal {i}", org["id"]) for i in range(3)]

    assert api.get(f"/organizations/{org['id']}/delete-preview") == {"contacts": 4, "deals": 3}
    api.delete(f"/organizations/{org['id']}")
    api.get(f"/organizations/{org['id']}", status=404)

    # Contacts and deals are kept, with no organization.
    for contact in contacts:
        assert api.get(f"/contacts/{contact['id']}")["organization"] is None
    for deal in deals:
        assert api.get(f"/deals/{deal['id']}")["organization"] is None
    assert len(api.get("/contacts")) == 4
    assert len(api.get("/deals")) == 3


# ---------- Who added and last changed it ----------


def test_who_added_and_last_changed_it(api):
    org = api.org("Halden Freight")
    assert org["created_by"] == org["updated_by"] == who(JANE)
    assert who(JANE) == {"id": JANE.id, "name": "Jane Park"}

    edited = api.as_person(SAM).patch(f"/organizations/{org['id']}", {"industry": "Logistics"})
    assert edited["created_by"] == who(JANE)
    assert edited["updated_by"] == who(SAM)
    assert api.get(f"/organizations/{org['id']}")["updated_by"] == who(SAM)
    assert api.get("/organizations")[0]["updated_by"] == who(SAM)


def test_deleting_it_counts_as_a_change_to_its_contacts_and_deals(api):
    org = api.org("Halden Freight")
    contact = api.contact("Mara Okafor", organization_id=org["id"])
    deal = api.deal("Fleet pilot", org["id"])
    api.as_person(SAM).delete(f"/organizations/{org['id']}")
    assert api.get(f"/contacts/{contact['id']}")["updated_by"] == who(SAM)
    assert api.get(f"/deals/{deal['id']}")["updated_by"] == who(SAM)
    assert api.get(f"/deals/{deal['id']}")["created_by"] == who(JANE)
