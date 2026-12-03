"""Every route but /health and /config needs a sign-in, and the person comes from the token."""

import re
from datetime import timedelta

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.routing import iter_route_contexts
from sqlalchemy import select

from app.core.auth import User, make_test_token
from app.tables import users
from tests.conftest import SUPABASE
from tests.integration.conftest import JANE, SAM, signed_in

OPEN = {"/api/health", "/api/config"}

BAD_HEADERS = {
    "missing": {},
    "not bearer": {"Authorization": f"Basic {make_test_token(JANE)}"},
    "expired": {"Authorization": f"Bearer {make_test_token(JANE, expires_in=timedelta(minutes=-1))}"},
    "altered": {"Authorization": f"Bearer {make_test_token(JANE)[:-2]}xx"},
    "foreign": {"Authorization": f"Bearer {make_test_token(JANE, key='someone-elses-key-0123456789abcdef')}"},
}


def protected_routes(app) -> list[tuple[str, str]]:
    """Every method and path the app serves, from its route list, so routes left out
    of the API's schema count too, but the open ones and /test/*, with 1 for each id."""
    result = []
    for route in iter_route_contexts(app.routes):
        assert route.path, route
        if route.path in OPEN or route.path.startswith("/api/test/"):
            continue
        assert route.path.startswith("/api/"), route.path
        path = re.sub(r"\{[^}]+\}", "1", route.path)
        result.extend((method, path) for method in route.methods or [] if method != "HEAD")
    return result


@pytest.mark.parametrize("bad", BAD_HEADERS)
def test_every_route_refuses_a_request_without_a_good_token(client, bad):
    routes = protected_routes(client.app)
    assert len(routes) > 20
    for method, path in routes:
        response = client.request(method, path, headers={"Authorization": ""} | BAD_HEADERS[bad], json={})
        assert response.status_code == 401, f"{method} {path}"
        assert response.json() == {"detail": "Not signed in"}, f"{method} {path}"


def test_health_and_config_answer_without_a_sign_in(client):
    for path in OPEN:
        assert client.get(path, headers={"Authorization": ""}).status_code == 200


def test_the_api_schema_and_its_docs_pages_arent_served(client):
    for path in ["/docs", "/redoc", "/openapi.json"]:
        assert client.get(path, headers={"Authorization": ""}).status_code == 404, path


def test_an_outage_at_supabase_doesnt_sign_anyone_out(make_client, monkeypatch):
    client = make_client(test=False, **SUPABASE)
    tokens = client.app.state.tokens

    def supabase_down():
        raise jwt.PyJWKClientConnectionError("Fail to fetch data from the url")

    monkeypatch.setattr(tokens.keys, "fetch_data", supabase_down)
    token = jwt.encode({"sub": JANE.id}, ec.generate_private_key(ec.SECP256R1()), algorithm="ES256")
    response = client.get("/api/organizations", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 503
    assert response.json() == {"detail": "Can't check the sign-in right now. Try again."}


def test_the_person_is_saved_and_a_changed_name_is_saved_too(client):
    def saved():
        with client.app.state.engine.connect() as conn:
            return [tuple(row) for row in conn.execute(select(users.c.id, users.c.email, users.c.name))]

    client.get("/api/meta", headers=signed_in(SAM))
    client.get("/api/meta", headers=signed_in(SAM))
    assert saved() == [(SAM.id, SAM.email, "Sam Lee")]

    renamed = User(id=SAM.id, email=SAM.email, name="Samuel Lee")
    client.get("/api/meta", headers=signed_in(renamed))
    assert saved() == [(SAM.id, SAM.email, "Samuel Lee")]


def test_outside_test_mode_the_test_calls_dont_exist_and_test_tokens_are_refused(make_client):
    client = make_client(test=False, **SUPABASE)
    assert client.post("/api/test/reset").status_code == 404
    assert client.post("/api/test/sign-in", json={"email": JANE.email, "password": "test-password"}).status_code == 404
    response = client.get("/api/organizations", headers=signed_in(JANE))
    assert response.status_code == 401
    assert response.json() == {"detail": "Not signed in"}


def test_the_test_sign_in(client):
    response = client.post("/api/test/sign-in", json={"email": "jane.park@example.com", "password": "test-password"})
    assert response.status_code == 200
    session = response.json()
    assert session["user"] == {"id": JANE.id, "email": JANE.email, "name": "Jane Park"}
    assert client.get("/api/meta", headers={"Authorization": f"Bearer {session['access_token']}"}).status_code == 200

    alex = client.post("/api/test/sign-in", json={"email": "alex.morgan@example.com", "password": "test-password"})
    assert alex.json()["user"]["name"] == ""


@pytest.mark.parametrize(
    "body",
    [
        {"email": "jane.park@example.com", "password": "wrong"},
        {"email": "nobody@example.com", "password": "test-password"},
    ],
)
def test_the_test_sign_in_refuses_a_wrong_email_or_password(client, body):
    response = client.post("/api/test/sign-in", json=body)
    assert response.status_code == 401
    assert response.json() == {"detail": "Wrong email or password."}
