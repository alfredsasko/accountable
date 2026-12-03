"""Apps for the integration tests, each on its own copy of a database the
migrations built, in test mode, with a clock fixed at 2026-11-19 14:30 local time.
Requests are signed in as Jane Park unless a test says otherwise."""

import shutil
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.core import clock
from app.core.auth import User, make_test_token
from app.core.db import make_engine
from app.core.migrate import migrate
from app.main import create_app
from app.testing import PEOPLE
from tests.conftest import make_settings

NOW = datetime(2026, 11, 19, 14, 30)
TODAY = date(2026, 11, 19)
JANE, SAM, ALEX = PEOPLE


def z(moment: datetime) -> str:
    """A time as the API writes it: UTC, ending in Z."""
    return moment.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def signed_in(person: User = JANE) -> dict[str, str]:
    return {"Authorization": f"Bearer {make_test_token(person)}"}


def who(person: User | None) -> dict | None:
    """created_by or updated_by as the API sends them."""
    return None if person is None else {"id": person.id, "name": person.name or person.email}


@pytest.fixture
def at():
    """Times relative to the fixed now, as the API writes them: at(hours=-2)."""
    now = NOW.astimezone(UTC)
    return lambda **delta: z(now + timedelta(**delta))


class Api:
    """Short helpers that call the API as one person and check the answer."""

    def __init__(self, client: TestClient, person: User = JANE):
        self.client = client
        self.person = person
        self.headers = signed_in(person)

    def as_person(self, person: User) -> "Api":
        """The same app, signed in as someone else."""
        return Api(self.client, person)

    def get(self, path: str, status: int = 200):
        response = self.client.get(f"/api{path}", headers=self.headers)
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def post(self, path: str, body: dict | None = None, status: int = 201):
        response = self.client.post(f"/api{path}", json=body or {}, headers=self.headers)
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def patch(self, path: str, body: dict, status: int = 200):
        response = self.client.patch(f"/api{path}", json=body, headers=self.headers)
        assert response.status_code == status, response.text
        return response.json() if response.content else None

    def delete(self, path: str, status: int = 204):
        response = self.client.delete(f"/api{path}", headers=self.headers)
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


@pytest.fixture(scope="session")
def template_db(tmp_path_factory) -> Path:
    """An empty database the migrations built, once per run. Each test copies it,
    which is much quicker than migrating each time."""
    path = tmp_path_factory.mktemp("template") / "template.db"
    engine = make_engine(f"sqlite:///{path}")
    migrate(engine)
    engine.dispose()
    return path


@pytest.fixture
def db_path(tmp_path) -> Path:
    return tmp_path / "test.db"


@pytest.fixture
def make_client(db_path, template_db):
    """Starts an app on a database file. Call it again on the same file for a 'restart'.
    With empty=False and no file yet, the app makes a new database, which fills
    itself with sample data in test mode."""
    clients = []

    def _make(path: Path = db_path, empty: bool = True, frontend: Path | None = None, **settings) -> TestClient:
        if empty and not Path(path).exists():
            shutil.copy(template_db, path)
        clock.freeze_at(NOW)
        settings.setdefault("test", True)
        # TestClient sends "Host: testserver".
        settings.setdefault("allowed_hosts", ["testserver"])
        app = create_app(make_settings(database_url=f"sqlite:///{path}", **settings), frontend=frontend)
        client = TestClient(app, raise_server_exceptions=False, headers=signed_in(JANE))
        client.__enter__()
        clients.append(client)
        return client

    yield _make
    for client in clients:
        client.__exit__(None, None, None)


@pytest.fixture
def client(make_client):
    """An app on an empty database, signed in as Jane Park."""
    return make_client()


@pytest.fixture
def api(client) -> Api:
    return Api(client)


@pytest.fixture
def sample_client(make_client, tmp_path):
    """An app on a new database, which fills itself with sample data."""
    return make_client(tmp_path / "sample.db", empty=False)


@pytest.fixture
def sample_api(sample_client) -> Api:
    return Api(sample_client)
