"""The settings: required outside test mode, SQLite only in test mode, .env
before the shell, and errors that never print the database password."""

import traceback

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app
from app.seed.__main__ import main as seed
from tests.conftest import SUPABASE, make_settings

FROM_FILE = "postgresql://user:password@from-file.example:5432/postgres"
FROM_SHELL = "postgresql://user:password@from-shell.example:5432/postgres"


@pytest.fixture
def env_file(tmp_path, monkeypatch):
    """A made-up .env in an empty folder the test runs in."""
    monkeypatch.chdir(tmp_path)
    (tmp_path / ".env").write_text(
        f"DATABASE_URL={FROM_FILE}\nSUPABASE_URL={SUPABASE['supabase_url']}\n"
        f"SUPABASE_PUBLISHABLE_KEY={SUPABASE['supabase_publishable_key']}\n"
    )
    return tmp_path


def test_env_file_wins_over_the_shell(env_file, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", FROM_SHELL)
    assert "from-file.example" in Settings().database_url


def test_the_shell_fills_in_what_env_file_leaves_out(env_file, monkeypatch):
    (env_file / ".env").write_text(f"SUPABASE_URL={SUPABASE['supabase_url']}\n")
    monkeypatch.setenv("DATABASE_URL", FROM_SHELL)
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "made-up-key")
    settings = Settings()
    assert "from-shell.example" in settings.database_url
    assert settings.supabase_publishable_key == "made-up-key"


def test_without_env_file_the_settings_come_from_the_environment(tmp_path, monkeypatch):
    """As on Render."""
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("DATABASE_URL", FROM_SHELL)
    monkeypatch.setenv("SUPABASE_URL", SUPABASE["supabase_url"])
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", "made-up-key")
    assert "from-shell.example" in Settings().database_url


def test_test_mode_never_reads_env_file(env_file, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TEST", "1")
    monkeypatch.setenv("DATABASE_URL", "sqlite:///data/test.db")
    settings = Settings()
    assert settings.test
    assert settings.database_url == "sqlite:///data/test.db"
    assert settings.supabase_url == ""


def test_test_mode_never_opens_env_file(env_file, monkeypatch):
    # Not only are its values left out: a file that can't be read, here one that
    # isn't text, would stop the tests and `npm run dev` from starting.
    (env_file / ".env").write_bytes(b"DATABASE_URL=\x81\xfe\xff\n")
    monkeypatch.setenv("ACCOUNTABLE_TEST", "1")
    monkeypatch.setenv("DATABASE_URL", "sqlite:///data/test.db")
    assert Settings().database_url == "sqlite:///data/test.db"


def test_a_test_mode_value_that_isnt_yes_or_no_is_refused(env_file, monkeypatch):
    monkeypatch.setenv("ACCOUNTABLE_TEST", "maybe")
    with pytest.raises(ValidationError, match="ACCOUNTABLE_TEST"):
        Settings()


def test_missing_settings_are_named():
    with pytest.raises(ValidationError, match="Missing settings: DATABASE_URL, SUPABASE_PUBLISHABLE_KEY"):
        make_settings(supabase_url="https://made-up.supabase.example")


def test_test_mode_needs_none_of_the_supabase_settings():
    settings = make_settings(test=True, database_url="sqlite:///data/test.db")
    assert settings.supabase_url == ""


def test_test_mode_refuses_a_postgres_database():
    with pytest.raises(ValidationError, match="only runs on SQLite"):
        make_settings(test=True, database_url="postgresql://user:password@db.example:5432/postgres")


def test_supabases_address_uses_psycopg():
    settings = make_settings(database_url="postgresql://user:password@db.example:5432/postgres", **SUPABASE)
    assert settings.database_url == "postgresql+psycopg://user:password@db.example:5432/postgres"


def test_renders_own_address_is_an_allowed_host():
    settings = make_settings(
        test=True, database_url="sqlite:///data/test.db", render_external_hostname="accountable.onrender.com"
    )
    assert settings.hosts == ["localhost", "127.0.0.1", "accountable.onrender.com"]
    assert make_settings(test=True, database_url="sqlite:///data/test.db").hosts == ["localhost", "127.0.0.1"]


# A made-up database password, which no error may ever print.
PASSWORD = "pw-4417"
# Short, as pydantic shortens long values in its errors.
WITH_PASSWORD = f"postgresql://u:{PASSWORD}@db/x"


def printed(error: BaseException) -> str:
    """What Python prints when the error stops the app or the seed command."""
    return "".join(traceback.format_exception(error))


@pytest.mark.parametrize("start", [Settings, create_app, seed], ids=["settings", "app start", "npm run seed"])
@pytest.mark.parametrize(
    ("settings", "reason"),
    [
        ({"DATABASE_URL": WITH_PASSWORD}, "Missing settings: SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY"),
        ({"DATABASE_URL": WITH_PASSWORD, "ACCOUNTABLE_TEST": "1"}, "only runs on SQLite"),
    ],
    ids=["missing settings", "test mode on postgres"],
)
def test_a_settings_error_never_prints_the_database_password(tmp_path, monkeypatch, start, settings, reason):
    monkeypatch.chdir(tmp_path)  # an empty folder, with no settings file
    for name, value in settings.items():
        monkeypatch.setenv(name, value)
    with pytest.raises(ValidationError) as caught:
        start()
    assert reason in printed(caught.value)
    assert PASSWORD not in printed(caught.value)
