"""`npm run check:supabase`: the three test accounts on the team's real Supabase.

Signs in as Jane Park, Sam Lee and alex.morgan@example.com with SUPABASE_TEST_PASSWORD,
checks the app's own token check knows who each one is, then signs out. Also checks
that the public test-mode password opens none of them, and that nobody can sign up or
sign in anonymously.

Not part of `npm run check`: it needs the internet, the settings in .env and the private
password, which CI doesn't have, and Supabase allows only about 30 sign-ins per 5
minutes. It reads nothing and changes nothing in the database. Supabase only records
each sign-in.
"""

import json
import urllib.error
import urllib.request
from typing import Any

import pytest
from pydantic import SecretStr
from pydantic_settings import BaseSettings, PydanticBaseSettingsSource, SettingsConfigDict

from app.core.auth import SupabaseTokens
from app.testing import TEST_PASSWORD

# Each test account's email, and the display name the app should show for it.
# Alex has none, so the app shows the email.
ACCOUNTS = [
    ("jane.park@example.com", "Jane Park"),
    ("sam.lee@example.com", "Sam Lee"),
    ("alex.morgan@example.com", ""),
]


class CheckSettings(BaseSettings):
    """The Supabase settings and the test accounts' password. The password is a
    SecretStr, so a failing test never prints it."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    supabase_url: str = ""
    supabase_publishable_key: str = ""
    supabase_test_password: SecretStr = SecretStr("")

    @classmethod
    def settings_customise_sources(
        cls,
        settings_cls: type[BaseSettings],
        init_settings: PydanticBaseSettingsSource,
        env_settings: PydanticBaseSettingsSource,
        dotenv_settings: PydanticBaseSettingsSource,
        file_secret_settings: PydanticBaseSettingsSource,
    ) -> tuple[PydanticBaseSettingsSource, ...]:
        # .env wins over the shell, as in the app (core/config.py).
        return (init_settings, dotenv_settings, env_settings)


@pytest.fixture(scope="module")
def settings() -> CheckSettings:
    found = CheckSettings()
    missing = [
        name
        for name, value in [
            ("SUPABASE_URL", found.supabase_url),
            ("SUPABASE_PUBLISHABLE_KEY", found.supabase_publishable_key),
            ("SUPABASE_TEST_PASSWORD", found.supabase_test_password.get_secret_value()),
        ]
        if not value
    ]
    if missing:
        pytest.fail(f"Missing in .env: {', '.join(missing)}. Ask the repository's owner for SUPABASE_TEST_PASSWORD.")
    return found


def _reveal(value: object) -> str:
    """Turns the password into text only inside the request body. Everywhere else it's
    a SecretStr, so pytest never prints it, even in the arguments of a failing call."""
    if isinstance(value, SecretStr):
        return value.get_secret_value()
    raise TypeError(f"Can't send {type(value).__name__}")


def _post(settings: CheckSettings, path: str, body: dict[str, Any], token: str = "") -> tuple[int, dict[str, Any]]:
    headers = {"apikey": settings.supabase_publishable_key, "Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(
        f"{settings.supabase_url.rstrip('/')}/auth/v1/{path}",
        data=json.dumps(body, default=_reveal).encode(),
        headers=headers,
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as response:
            text = response.read()
            return response.status, json.loads(text) if text else {}
    except urllib.error.HTTPError as error:
        text = error.read()
        return error.code, json.loads(text) if text else {}


def sign_in(settings: CheckSettings, email: str, password: SecretStr) -> tuple[int, dict[str, Any]]:
    return _post(settings, "token?grant_type=password", {"email": email, "password": password})


def sign_out(settings: CheckSettings, session: dict[str, Any]) -> None:
    """Ends the session the check started, so it leaves no signed-in session behind.
    Only that one: with no scope, Supabase would end every session of the account,
    signing out the developers using it too."""
    status, answer = _post(settings, "logout?scope=local", {}, token=session["access_token"])
    assert status == 204, f"Signing out failed ({status}): {answer.get('msg') or answer.get('error_description')}"


def test_nobody_can_sign_up_or_sign_in_anonymously(settings):
    # The app takes anyone with a token from this project as a teammate, so Supabase
    # must hand tokens only to the people added in its dashboard.
    request = urllib.request.Request(
        f"{settings.supabase_url.rstrip('/')}/auth/v1/settings",
        headers={"apikey": settings.supabase_publishable_key},
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        auth = json.load(response)
    assert auth["disable_signup"] is True, "Sign-ups are on. Turn off 'Allow new users to sign up' in Supabase."
    assert auth["external"]["anonymous_users"] is False, "Anonymous sign-ins are on. Turn them off in Supabase."


def test_the_test_accounts_password_isnt_the_public_test_mode_password(settings):
    assert settings.supabase_test_password.get_secret_value() != TEST_PASSWORD, (
        "SUPABASE_TEST_PASSWORD is the public test-mode password. Give the test accounts a private one "
        "(docs/specs/development.md, Signing in)."
    )


@pytest.mark.parametrize(("email", "name"), ACCOUNTS)
def test_each_test_account_signs_in_and_the_app_knows_who_it_is(settings, email, name):
    status, session = sign_in(settings, email, settings.supabase_test_password)
    assert status == 200, f"{email} can't sign in: {session.get('msg') or session.get('error_description')}"
    try:
        user = SupabaseTokens(settings.supabase_url).check(session["access_token"])
    finally:
        sign_out(settings, session)
    assert (user.email, user.name) == (email, name)


@pytest.mark.parametrize("email", [email for email, _ in ACCOUNTS])
def test_the_public_test_mode_password_doesnt_open_a_test_account(settings, email):
    status, session = sign_in(settings, email, SecretStr(TEST_PASSWORD))
    if status == 200:
        sign_out(settings, session)
    assert (status, session.get("error_code")) == (400, "invalid_credentials"), (
        f"{email} opens with the public test-mode password. Change it (docs/specs/development.md, Signing in)."
    )
