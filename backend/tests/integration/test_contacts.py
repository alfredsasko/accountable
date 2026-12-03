from tests.integration.conftest import ALEX, JANE, SAM, who


def test_create_read_and_update(api):
    org = api.org("Ostara Health")
    contact = api.contact(
        " Dev Raman ", email="dev@ostara.example", phone="+1 555 0101", job_title="CTO", organization_id=org["id"]
    )
    assert contact["name"] == "Dev Raman"
    assert contact["organization"] == {"id": org["id"], "name": "Ostara Health"}

    read = api.get(f"/contacts/{contact['id']}")
    assert read["email"] == "dev@ostara.example"
    assert read["deals"] == []

    updated = api.patch(f"/contacts/{contact['id']}", {"status": "qualified", "organization_id": None})
    assert updated["status"] == "qualified"
    assert updated["organization"] is None
    assert updated["job_title"] == "CTO"


def test_new_contacts_start_as_lead(api):
    assert api.contact("Fresh Lead")["status"] == "lead"


def test_the_name_is_required(api):
    assert api.post("/contacts", {"email": "a@b.example"}, status=422) == {"errors": {"name": "Name is required."}}
    assert api.post("/contacts", {"name": " "}, status=422) == {"errors": {"name": "Name is required."}}


def test_the_email_must_look_like_an_email(api):
    for bad in ["jane", "jane@example", "jane @example.com", "@example.com"]:
        body = api.post("/contacts", {"name": "Jane", "email": bad}, status=422)
        assert body == {"errors": {"email": "Enter an email address like name@example.com."}}, bad
    assert api.contact("Jane", email="jane.park@acme.example")["email"] == "jane.park@acme.example"
    assert api.contact("No Email", email="")["email"] is None


def test_a_link_to_a_missing_organization_is_refused(api):
    body = api.post("/contacts", {"name": "Jane", "organization_id": 999}, status=422)
    assert body == {"errors": {"organization_id": "That organization doesn't exist."}}


def test_a_bad_status_is_refused(api):
    body = api.post("/contacts", {"name": "Jane", "status": "vip"}, status=422)
    assert list(body["errors"]) == ["status"]


def test_the_status_filter(api):
    api.contact("Lead One")
    api.contact("Lead Two")
    api.contact("Qualified One", status="qualified")
    api.contact("Customer One", status="customer")
    assert [c["name"] for c in api.get("/contacts?status=lead")] == ["Lead One", "Lead Two"]
    assert [c["name"] for c in api.get("/contacts?status=qualified")] == ["Qualified One"]
    assert [c["name"] for c in api.get("/contacts?status=customer")] == ["Customer One"]
    assert len(api.get("/contacts")) == 4
    api.get("/contacts?status=vip", status=422)


def test_the_page_lists_their_deals(api):
    contact = api.contact("Jane Park")
    deal = api.deal("Acme renewal", main_contact_id=contact["id"])
    api.deal("Someone else's")
    page = api.get(f"/contacts/{contact['id']}")
    assert [d["id"] for d in page["deals"]] == [deal["id"]]


def test_the_delete_preview_matches_the_delete(api):
    jane = api.contact("Jane Park")
    deals = [api.deal(f"Deal {i}", main_contact_id=jane["id"]) for i in range(2)]
    own = [api.activity(f"Note {i}", contact_id=jane["id"]) for i in range(6)]
    on_deal = api.activity("On the deal", deal_id=deals[0]["id"])

    assert api.get(f"/contacts/{jane['id']}/delete-preview") == {"deals": 2, "activities": 6}
    api.delete(f"/contacts/{jane['id']}")
    api.get(f"/contacts/{jane['id']}", status=404)

    # Deals are kept with no main contact, and their activities stay.
    for deal in deals:
        assert api.get(f"/deals/{deal['id']}")["main_contact"] is None
    timeline = api.get(f"/deals/{deals[0]['id']}/timeline")
    assert [e["id"] for e in timeline if e["kind"] == "activity"] == [on_deal["id"]]
    # The contact's own activities are deleted.
    for activity in own:
        assert api.client.patch(f"/api/activities/{activity['id']}", json={"description": "x"}).status_code == 404


# ---------- Who added and last changed it ----------


def test_who_added_and_last_changed_it(api):
    contact = api.contact("Mara Okafor")
    assert contact["created_by"] == contact["updated_by"] == who(JANE)
    edited = api.as_person(SAM).patch(f"/contacts/{contact['id']}", {"status": "qualified"})
    assert edited["created_by"] == who(JANE)
    assert edited["updated_by"] == who(SAM)
    assert api.get("/contacts")[0]["updated_by"] == who(SAM)


def test_with_no_display_name_the_email_shows(api):
    contact = api.as_person(ALEX).contact("Mara Okafor")
    assert contact["created_by"] == {"id": ALEX.id, "name": "alex.morgan@example.com"}


def test_deleting_it_counts_as_a_change_to_its_deals(api):
    contact = api.contact("Mara Okafor")
    deal = api.deal("Fleet pilot", main_contact_id=contact["id"])
    api.as_person(SAM).delete(f"/contacts/{contact['id']}")
    assert api.get(f"/deals/{deal['id']}")["updated_by"] == who(SAM)
