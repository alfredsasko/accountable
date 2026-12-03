"""Runs the migrations. The app hands over its own connection (app.core.migrate).
From the command line, it connects to DATABASE_URL."""

from alembic import context

from app.tables import metadata


def _run(connection) -> None:
    # render_as_batch lets a later migration change a column on SQLite, which
    # can't alter columns in place.
    context.configure(connection=connection, target_metadata=metadata, render_as_batch=True)
    with context.begin_transaction():
        context.run_migrations()


connection = context.config.attributes.get("connection")
if connection is not None:
    _run(connection)
else:
    from app.core.config import Settings
    from app.core.db import make_engine

    engine = make_engine(Settings().database_url)
    with engine.begin() as conn:
        _run(conn)
    engine.dispose()
