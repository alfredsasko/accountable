"""Settings, from .env or the environment.

The three Supabase settings have no prefix, as Render and .env.example name them.
The settings only tests and development use keep the ACCOUNTABLE_ prefix.
"""

import os
from datetime import datetime
from typing import Any

from pydantic import Field, TypeAdapter, ValidationError, model_validator
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

REQUIRED = ("database_url", "supabase_url", "supabase_publishable_key")


def _test_mode_in_environment() -> bool:
    try:
        return TypeAdapter(bool).validate_python(os.environ.get("ACCOUNTABLE_TEST", "false"))
    except ValidationError:
        return False  # Settings itself then refuses the value, with its own message.


class Settings(BaseSettings):
    # hide_input_in_errors: an error would otherwise print every setting it was given,
    # the database password in DATABASE_URL included, in the startup or seed output.
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", validate_by_name=True, hide_input_in_errors=True)

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        """.env wins over the shell, so a DATABASE_URL left in the shell for something else
        can't send the app to the wrong database. Render has no .env, so it uses its own
        settings."""
        return (init_settings, dotenv_settings, env_settings, file_secret_settings)

    def __init__(self, **values: Any) -> None:
        # Test mode never opens .env: its settings come from the tests and `npm run dev`
        # only, so it never sees the team's Supabase settings, and a .env it can't read
        # can't stop it. pydantic-settings reads the file before the sources above are
        # chosen, so it's switched off here.
        if _test_mode_in_environment():
            values["_env_file"] = None
        super().__init__(**values)

    # Supabase's Postgres connection string, or a SQLite file's URL in test mode.
    database_url: str = ""
    supabase_url: str = ""
    supabase_publishable_key: str = ""
    # A local time such as 2026-11-19T14:30:00. The clock starts there and runs on.
    now: datetime | None = Field(None, validation_alias="ACCOUNTABLE_NOW")
    # Test mode: the test sign-in, POST /api/test/reset, and sample data in a new
    # database. Only the tests and `npm run dev` set it, never Render.
    test: bool = Field(False, validation_alias="ACCOUNTABLE_TEST")
    # Host names the API answers to. Anything else is refused, so a web page
    # can't reach the API through DNS rebinding (its own name pointed at this computer).
    allowed_hosts: list[str] = Field(["localhost", "127.0.0.1"], validation_alias="ACCOUNTABLE_ALLOWED_HOSTS")
    # The service's own address on Render, which Render sets.
    render_external_hostname: str = ""

    @model_validator(mode="after")
    def _check(self) -> "Settings":
        if self.test:
            # Test mode signs anyone in with a key kept in the repository, so it
            # must never reach the team's data.
            if not self.database_url.startswith("sqlite"):
                raise ValueError(
                    "Test mode (ACCOUNTABLE_TEST) only runs on SQLite: DATABASE_URL must start with sqlite."
                )
        else:
            missing = [name.upper() for name in REQUIRED if not getattr(self, name)]
            if missing:
                raise ValueError(f"Missing settings: {', '.join(missing)}. Set them in .env or the environment.")
        # SQLAlchemy needs to be told to use psycopg 3 for Supabase's postgresql:// address.
        if self.database_url.startswith("postgresql://"):
            self.database_url = "postgresql+psycopg://" + self.database_url.removeprefix("postgresql://")
        return self

    @property
    def hosts(self) -> list[str]:
        return (
            [*self.allowed_hosts, self.render_external_hostname]
            if self.render_external_hostname
            else self.allowed_hosts
        )
