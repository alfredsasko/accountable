"""`uv run python -m app.seed` (npm run seed): runs the migrations, then fills the
database DATABASE_URL names with sample data, only if it's empty. It never wipes
anything, so it can't erase the team's data."""

import sys

from app.core import clock
from app.core.config import Settings
from app.core.db import DatabaseUnreachable, check_connection, make_engine
from app.core.migrate import migrate
from app.seed.generate import fill_if_empty

REFUSED = "The database already has data. npm run seed only fills an empty database."


def main() -> int:
    settings = Settings()
    if settings.now is not None:
        clock.start_at(settings.now)
    engine = make_engine(settings.database_url)
    try:
        check_connection(engine)
        migrate(engine)
        with engine.begin() as conn:
            counts = fill_if_empty(conn)
    except DatabaseUnreachable as error:
        print(error, file=sys.stderr)
        return 2
    finally:
        engine.dispose()
    if counts is None:
        print(REFUSED)
        return 1
    print(
        f"Sample data loaded: {counts['organizations']} organizations, {counts['contacts']} contacts, "
        f"{counts['deals']} deals, {counts['activities']} activities."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
