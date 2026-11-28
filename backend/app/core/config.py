"""Settings, read from environment variables that start with ACCOUNTABLE_."""

from datetime import datetime

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ACCOUNTABLE_")

    # Path to the SQLite file, relative to the folder the server starts in.
    db: str = "data/accountable.db"
    # A local time such as 2026-11-19T14:30:00. The clock starts there and runs on.
    now: datetime | None = None
    # Mounts POST /api/test/reset. Only the end-to-end servers set it.
    test: bool = False
    # Host names the API answers to. Anything else is refused, so a web page
    # can't reach the API through DNS rebinding (its own name pointed at this computer).
    allowed_hosts: list[str] = ["localhost", "127.0.0.1"]
