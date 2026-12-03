"""A database that can't be reached stops the app and the seed with one clear message."""

import pytest
from sqlalchemy.exc import OperationalError

from app.core.db import _reason
from app.main import create_app
from app.seed.__main__ import main
from tests.conftest import SUPABASE, make_settings


def test_the_reason_is_the_databases_own_words():
    supabase = OperationalError(
        "connect",
        {},
        Exception(
            'connection failed: connection to server at "54.229.189.117", port 5432 failed: FATAL:  '
            'password authentication failed for user "postgres"\nMultiple connection attempts failed.'
        ),
    )
    assert _reason(supabase) == 'password authentication failed for user "postgres"'
    assert _reason(OperationalError("connect", {}, Exception("unable to open database file"))) == (
        "unable to open database file"
    )


def test_the_app_stops_before_starting_and_says_what_to_check(tmp_path):
    # A folder isn't a database file, so SQLite can't open it.
    settings = make_settings(database_url=f"sqlite:///{tmp_path}", **SUPABASE)
    with pytest.raises(SystemExit) as stopped:
        create_app(settings, frontend=None)
    message = str(stopped.value)
    assert message.startswith("Can't connect to the database: unable to open database file.")
    assert "DATABASE_URL" in message
    assert "Session pooler" in message


def test_the_seed_says_the_same_and_changes_nothing(monkeypatch, tmp_path, capsys):
    monkeypatch.chdir(tmp_path)
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}")
    monkeypatch.setenv("SUPABASE_URL", SUPABASE["supabase_url"])
    monkeypatch.setenv("SUPABASE_PUBLISHABLE_KEY", SUPABASE["supabase_publishable_key"])
    assert main() == 2
    output = capsys.readouterr()
    assert output.out == ""
    assert output.err.startswith("Can't connect to the database: unable to open database file.")
