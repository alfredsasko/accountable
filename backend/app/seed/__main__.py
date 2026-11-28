"""`uv run python -m app.seed` (npm run seed): wipes the database and refills it."""

from app.core import clock
from app.core.config import Settings
from app.core.db import make_engine
from app.seed.generate import reset


def main() -> None:
    settings = Settings()
    if settings.now is not None:
        clock.start_at(settings.now)
    engine = make_engine(settings.db)
    counts = reset(engine)
    engine.dispose()
    print(
        f"Sample data loaded: {counts['organizations']} organizations, {counts['contacts']} contacts, "
        f"{counts['deals']} deals, {counts['activities']} activities."
    )


if __name__ == "__main__":
    main()
