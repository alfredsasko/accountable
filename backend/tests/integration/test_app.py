from sqlalchemy import func, select

from app.tables import organizations
from tests.conftest import SUPABASE


def test_meta_lists_six_stages(client):
    response = client.get("/api/meta")
    assert response.status_code == 200
    body = response.json()
    assert [s["key"] for s in body["stages"]] == ["new", "qualified", "proposal", "negotiation", "won", "lost"]
    assert [s["probability"] for s in body["stages"]] == [10, 25, 50, 75, 100, 0]
    assert body["today"] == "2026-11-19"
    assert body["quarter_start"] == "2026-10-01"
    assert body["now"].endswith("Z")


def test_unknown_ids_answer_404(api):
    for path, what in [
        ("/organizations/999", "Organization"),
        ("/contacts/999", "Contact"),
        ("/deals/999", "Deal"),
        ("/deals/999/timeline", "Deal"),
        ("/contacts/999/timeline", "Contact"),
        ("/deals/999/delete-preview", "Deal"),
    ]:
        assert api.get(path, status=404) == {"detail": f"{what} not found"}
    response = api.client.patch("/api/activities/999", json={"description": "x"})
    assert response.status_code == 404
    assert response.json() == {"detail": "Activity not found"}
    assert api.client.delete("/api/deals/999").status_code == 404


def test_bad_input_answers_422_with_a_message_for_each_field(api):
    body = api.post("/deals", {"name": " ", "value": -5}, status=422)
    assert body == {
        "errors": {
            "name": "Name is required.",
            "organization_id": "Organization is required.",
            "value": "Enter 0 or more.",
        }
    }


def test_a_bad_query_value_answers_422(api):
    body = api.get("/dashboard?period=forever", status=422)
    assert list(body["errors"]) == ["period"]


def test_an_unexpected_error_answers_500_with_json(client):
    def boom():
        raise RuntimeError("Something broke")

    client.app.add_api_route("/api/boom", boom)
    response = client.get("/api/boom")
    assert response.status_code == 500
    assert response.json() == {"detail": "Something went wrong on the server."}


def test_data_survives_a_restart(make_client, db_path):
    first = make_client(db_path)
    org = first.post("/api/organizations", json={"name": "Ostara Health"}).json()
    first.patch(f"/api/organizations/{org['id']}", json={"industry": "Healthcare"})

    second = make_client(db_path, empty=False)
    seen = second.get(f"/api/organizations/{org['id']}").json()
    assert seen["name"] == "Ostara Health"
    assert seen["industry"] == "Healthcare"


def test_foreign_keys_are_on(client):
    with client.app.state.engine.connect() as conn:
        assert conn.exec_driver_sql("PRAGMA foreign_keys").scalar() == 1


def test_a_new_database_fills_itself_on_startup(sample_api):
    assert len(sample_api.get("/organizations")) == 25
    assert len(sample_api.get("/contacts")) == 80
    assert len(sample_api.get("/deals")) == 140
    dashboard = sample_api.get("/dashboard")
    assert dashboard["won"]["deals_won"] > 0
    assert len(dashboard["recent_activity"]) == 10


def test_outside_test_mode_a_new_database_stays_empty(make_client, tmp_path):
    client = make_client(tmp_path / "team.db", empty=False, test=False, **SUPABASE)
    with client.app.state.engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(organizations)).scalar_one() == 0


def test_an_emptied_database_isnt_refilled_on_restart(make_client, tmp_path):
    path = str(tmp_path / "emptied.db")
    first = make_client(path, empty=False)
    for deal in first.get("/api/deals").json():
        first.delete(f"/api/deals/{deal['id']}")
    second = make_client(path, empty=False)
    assert second.get("/api/deals").json() == []


def test_the_test_reset_call_refills_the_database(make_client, tmp_path):
    client = make_client(str(tmp_path / "e2e.db"), empty=False, test=True)
    client.delete("/api/deals/1")
    response = client.post("/api/test/reset")
    assert response.status_code == 200
    assert response.json() == {"organizations": 25, "contacts": 80, "deals": 140, "activities": 350}
    assert client.get("/api/deals/1").status_code == 200


def test_health_and_config_in_test_mode(client):
    assert client.get("/api/health").json() == "ok"
    assert client.get("/api/config").json() == {"mode": "test"}


def test_health_and_config_outside_test_mode(make_client):
    client = make_client(test=False, **SUPABASE)
    assert client.get("/api/health").json() == "ok"
    assert client.get("/api/config").json() == {
        "mode": "supabase",
        "url": SUPABASE["supabase_url"],
        "publishable_key": SUPABASE["supabase_publishable_key"],
    }


def test_the_built_app_is_served_for_every_address_but_the_api(make_client, tmp_path):
    dist = tmp_path / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<!doctype html><title>Accountable</title>")
    (dist / "assets" / "app.js").write_text("console.log('app')")
    client = make_client(frontend=dist)

    for path in ("/", "/deals/12", "/organizations"):
        response = client.get(path)
        assert response.status_code == 200, path
        assert response.text == "<!doctype html><title>Accountable</title>", path
    assert client.get("/assets/app.js").text == "console.log('app')"
    # Nothing outside the built app's folder.
    assert "Accountable" in client.get("/assets/../../dist/index.html").text
    for path in ("/api/nothing-here", "/api"):
        response = client.get(path)
        assert response.status_code == 404, path
        assert response.json() == {"detail": "Not Found"}


def test_renders_own_address_is_allowed(make_client):
    client = make_client(allowed_hosts=["localhost", "127.0.0.1"], render_external_hostname="accountable.onrender.com")
    assert client.get("/api/health", headers={"host": "accountable.onrender.com"}).status_code == 200
    assert client.get("/api/health", headers={"host": "someone-else.onrender.com"}).status_code == 400


def test_the_api_answers_only_to_this_computers_names(make_client):
    # The default hosts, as `npm run dev` runs them, rather than the test client's.
    client = make_client(allowed_hosts=["localhost", "127.0.0.1"])
    for host in ("localhost:5173", "127.0.0.1:8000"):
        assert client.get("/api/meta", headers={"host": host}).status_code == 200
    # A web page that points its own name at this computer (DNS rebinding) is refused.
    assert client.get("/api/contacts", headers={"host": "evil.example:8000"}).status_code == 400
