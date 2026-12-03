"""Every test builds its own settings, and never reads .env or the shell's
settings, so no test can reach Supabase or the team's data."""

import pytest

from app.core.config import Settings

SETTINGS_IN_THE_ENVIRONMENT = [
    "DATABASE_URL",
    "SUPABASE_URL",
    "SUPABASE_PUBLISHABLE_KEY",
    "RENDER_EXTERNAL_HOSTNAME",
    "ACCOUNTABLE_TEST",
    "ACCOUNTABLE_NOW",
    "ACCOUNTABLE_ALLOWED_HOSTS",
]

# Made-up Supabase settings that lead nowhere, for apps outside test mode.
SUPABASE = {"supabase_url": "https://made-up.supabase.example", "supabase_publishable_key": "made-up-key"}


@pytest.fixture(autouse=True)
def _no_settings_from_outside(monkeypatch):
    for name in SETTINGS_IN_THE_ENVIRONMENT:
        monkeypatch.delenv(name, raising=False)


def make_settings(**values) -> Settings:
    """Settings from the values given only. _env_file=None means .env is never read."""
    return Settings(_env_file=None, **values)
