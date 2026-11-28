"""The database engine, and one connection and transaction per request."""

from collections.abc import Iterator
from pathlib import Path
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import Connection, Engine, create_engine, event, inspect


def make_engine(path: str) -> Engine:
    """An engine for the SQLite file at path, with foreign keys turned on."""
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{path}",
        connect_args={"timeout": 15, "check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.close()

    return engine


def create_tables(engine: Engine) -> bool:
    """Creates any missing tables. True if the database had none, so it's new."""
    from app.tables import TABLE_NAMES, metadata

    existing = set(inspect(engine).get_table_names())
    metadata.create_all(engine)
    return not existing.intersection(TABLE_NAMES)


def _request_conn(request: Request) -> Iterator[Connection]:
    with request.app.state.engine.begin() as conn:
        yield conn


# One request at a time uses the database: SQLite has one writer, and with one
# user the requests are short. The transaction commits before the answer is sent,
# so a refetch right after a save always sees the change.
Conn = Annotated[Connection, Depends(_request_conn, scope="function", max_concurrency=1)]
