"""The migrations build the schema tables.py describes, from nothing."""

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Engine, text

from app.core.db import make_engine
from app.core.migrate import migrate
from app.tables import metadata


def schema(engine: Engine) -> list[tuple]:
    with engine.connect() as conn:
        return list(conn.execute(text("SELECT type, name, sql FROM sqlite_master ORDER BY name")))


def test_from_nothing_the_schema_matches_tables_py(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'new.db'}")
    migrate(engine)
    with engine.connect() as conn:
        differences = compare_metadata(MigrationContext.configure(conn), metadata)
    engine.dispose()
    assert differences == []


def test_running_them_again_changes_nothing(tmp_path):
    engine = make_engine(f"sqlite:///{tmp_path / 'again.db'}")
    migrate(engine)
    before = schema(engine)
    migrate(engine)
    assert schema(engine) == before
    engine.dispose()
