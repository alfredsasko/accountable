"""The database engine, and one connection and transaction per request."""

from collections.abc import AsyncIterator, Iterator
from contextlib import AbstractAsyncContextManager, nullcontext
from pathlib import Path
from typing import Annotated

import anyio
from fastapi import Depends, Request
from sqlalchemy import Connection, Engine, create_engine, event, func, make_url, select
from sqlalchemy.exc import OperationalError


def _lower(text: str | None) -> str | None:
    return text.lower() if text is not None else None


def make_engine(url: str) -> Engine:
    """An engine for Postgres or SQLite. SQLite gets foreign keys, and a lower()
    that folds every letter as Postgres does, not only A to Z."""
    parsed = make_url(url)
    if parsed.get_backend_name() != "sqlite":
        # Checks a pooled connection before use, since Supabase's pooler closes idle ones.
        # A wrong host fails after 10 seconds, rather than hanging the start.
        return create_engine(url, pool_pre_ping=True, pool_size=5, max_overflow=5, connect_args={"connect_timeout": 10})

    if parsed.database:
        Path(parsed.database).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(url, connect_args={"timeout": 15, "check_same_thread": False})

    @event.listens_for(engine, "connect")
    def _on_connect(dbapi_conn, _record):
        dbapi_conn.create_function("lower", 1, _lower, deterministic=True)
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.close()

    return engine


class DatabaseUnreachable(RuntimeError):
    """The database in DATABASE_URL can't be reached or refused the sign-in."""


HINT = (
    "Check DATABASE_URL in .env (or Render's settings): use Supabase's Session pooler string, "
    "with the database password in place of [YOUR-PASSWORD], no brackets left in, and any "
    "@ : / ? # % & in the password URL-encoded (such as %40 for @). A forgotten password can be "
    "reset in Supabase under Project Settings > Database."
)


def _reason(error: OperationalError) -> str:
    """The database's own words, such as 'password authentication failed for user "postgres"'.
    It never holds the password."""
    text = str(error.orig or error).strip()
    if "FATAL:" in text:
        text = text.split("FATAL:", 1)[1]
    return text.strip().splitlines()[0].strip()


def check_connection(engine: Engine) -> None:
    """Connects once, so a wrong DATABASE_URL stops the app with one clear message."""
    try:
        with engine.connect():
            pass
    except OperationalError as error:
        raise DatabaseUnreachable(f"Can't connect to the database: {_reason(error)}. {HINT}") from None


def request_gate(engine: Engine) -> AbstractAsyncContextManager:
    """SQLite has one writer, so it takes one request at a time. Postgres takes them side by side."""
    return anyio.Lock() if engine.dialect.name == "sqlite" else nullcontext()


async def _wait_for_turn(request: Request) -> AsyncIterator[None]:
    # Waiting here takes no thread, so requests queued for SQLite can't use up the thread pool.
    async with request.app.state.db_gate:
        yield


def _request_conn(
    request: Request, _turn: Annotated[None, Depends(_wait_for_turn, scope="function")]
) -> Iterator[Connection]:
    with request.app.state.engine.begin() as conn:
        yield conn


# Names the lock in lock_deals(). Any number would do.
DEALS_LOCK = 1


def lock_deals(conn: Connection) -> None:
    """Saves that change deals take turns from here until they commit: creating,
    editing and moving a deal, and deleting an organization or contact, which unlinks
    its deals. Each takes it before any other lock, so two saves can't wait on each
    other. Postgres runs requests side by side, and a row lock can't hold a stage
    with no deals yet: two cards moved into it at once would both get position 0.
    SQLite takes one request at a time anyway."""
    if conn.dialect.name == "postgresql":
        conn.execute(select(func.pg_advisory_xact_lock(DEALS_LOCK)))


# The transaction commits before the answer is sent, so a refetch right after a
# save always sees the change.
Conn = Annotated[Connection, Depends(_request_conn, scope="function")]
