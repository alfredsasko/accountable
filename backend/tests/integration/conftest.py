"""Apps for the integration tests, each with its own temporary database
and a clock fixed at 2026-11-19 14:30 local time."""

from datetime import date, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from app.core import clock
from app.core.config import Settings
from app.core.db import create_tables, make_engine
from app.main import create_app

NOW = datetime(2026, 11, 19, 14, 30)
TODAY = date(2026, 11, 19)


def z(moment: datetime) -> str:
    """A time as the API writes it: UTC, ending in Z."""
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@pytest.fixture
def at():
    """Times relative to the fixed now, as the API writes them: at(hours=-2)."""
    now = NOW.astimezone(timezone.utc)
    return lambda **delta: z(now + timedelta(**delta))


class Api:
    """Short helpers that call the API and check the answer."""

    def __init__(self, client: TestClient):
        self.client = client

    def get(self, path: str, status: int = 200):
        response = self.client.get(f"/api{path}")
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def post(self, path: str, body: dict | None = None, status: int = 201):
        response = self.client.post(f"/api{path}", json=body or {})
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def patch(self, path: str, body: dict, status: int = 200):
        response = self.client.patch(f"/api{path}", json=body)
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def delete(self, path: str, status: int = 204):
        response = self.client.delete(f"/api{path}")
        assert response.status_code == status, response.text

    def org(self, name: str = "Halden Freight", **fields) -> dict:
        return self.post("/organizations", {"name": name, **fields})

    def contact(self, name: str = "Mara Okafor", **fields) -> dict:
        return self.post("/contacts", {"name": name, **fields})

    def deal(self, name: str = "Fleet pilot", organization_id: int | None = None, **fields) -> dict:
        if organization_id is None:
            organization_id = self.org(f"Org for {name}")["id"]
        body = {"name": name, "organization_id": organization_id, "value": 10_000, **fields}
        return self.post("/deals", body)

    def activity(self, description: str = "Called them", **fields) -> dict:
        return self.post("/activities", {"description": description, **fields})

    def move(self, deal_id: int, stage: str, index: int = 0) -> dict:
        return self.post(f"/deals/{deal_id}/move", {"stage": stage, "index": index}, status=200)


@pytest.fixture
def db_path(tmp_path):
    return str(tmp_path / "test.db")


@pytest.fixture
def make_client(db_path):
    """Starts an app on a database file. Call it again on the same file for a 'restart'."""
    clients = []

    def _make(path: str = db_path, empty: bool = True, **settings) -> TestClient:
        if empty:
            # Tables made beforehand, so the app doesn't see a new database
            # and doesn't fill it with sample data.
            engine = make_engine(path)
            create_tables(engine)
            engine.dispose()
        clock.freeze_at(NOW)
        # TestClient sends "Host: testserver".
        settings.setdefault("allowed_hosts", ["testserver"])
        app = create_app(Settings(db=path, now=None, **settings))
        client = TestClient(app, raise_server_exceptions=False)
        client.__enter__()
        clients.append(client)
        return client

    yield _make
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client):
    """An app on an empty database."""
    return make_client()


@pytest.fixture
def api(client) -> Api:
    return Api(client)


@pytest.fixture
def sample_client(make_client, tmp_path):
    """An app on a new database, which fills itself with sample data."""
    return make_client(str(tmp_path / "sample.db"), empty=False)


@pytest.fixture
def sample_api(sample_client) -> Api:
    return Api(sample_client)
