"""`npm run seed` fills an empty database and refuses one with data."""

import pytest
from sqlalchemy import func, insert, select

from app.core.db import make_engine
from app.seed.__main__ import REFUSED, main
from app.tables import organizations
from tests.conftest import SUPABASE
from tests.integration.conftest import NOW


@pytest.fixture
def seed(monkeypatch, tmp_path):
    """Runs the command on a database file of its own, from a folder with no .env."""
    url = f"sqlite:///{tmp_path / 'team.db'}"
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setenv("SUPABASE_URL", SUPABASE["supabase_url"])
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", SUPABASE["supabase_publishable_key"])
    monkeypatch.setenv("ACCOUNTABLE_NOW", NOW.isoformat())
    engine = make_engine(url)
    yield engine
    engine.dispose()


def organization_names(engine) -> list[str]:
    with engine.connect() as conn:
        return list(conn.execute(select(organizations.c.name).order_by(organizations.c.id)).scalars())


def test_it_fills_an_empty_database(seed, capsys):
    assert main() == 0
    assert (
        capsys.readouterr().out.strip()
        == "Sample data loaded: 25 organizations, 80 contacts, 140 deals, 350 activities."
    )
    assert len(organization_names(seed)) == 25


def test_it_refuses_a_database_with_data_and_changes_nothing(seed, capsys):
    assert main() == 0
    with seed.begin() as conn:
        conn.execute(
            insert(organizations).values(name="Brand new", created_at=NOW.astimezone(), updated_at=NOW.astimezone())
        )
        conn.execute(organizations.delete().where(organizations.c.id == 1))
    before = organization_names(seed)
    capsys.readouterr()

    assert main() == 1
    assert capsys.readouterr().out.strip() == REFUSED
    assert REFUSED == "The database already has data. npm run seed only fills an empty database."
    assert organization_names(seed) == before
    with seed.connect() as conn:
        assert conn.execute(select(func.count()).select_from(organizations)).scalar_one() == 25
