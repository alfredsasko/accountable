"""Checking access tokens, in test mode and against Supabase's keys."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec
from jwt.algorithms import ECAlgorithm

from app.core.auth import (
    AUDIENCE,
    TEST_ISSUER,
    TEST_KEY,
    BadToken,
    SupabaseTokens,
    TestModeTokens,
    User,
    make_test_token,
)

JANE = User(id="user-1", email="jane.park@example.com", name="Jane Park")
SUPABASE_URL = "https://made-up.supabase.example"


def claims(**changes) -> dict:
    now = datetime.now(UTC)
    base = {
        "sub": JANE.id,
        "email": JANE.email,
        "user_metadata": {"display_name": JANE.name},
        "aud": AUDIENCE,
        "iss": TEST_ISSUER,
        "exp": now + timedelta(hours=1),
    }
    base.update(changes)
    return {key: value for key, value in base.items() if value is not None}


def signed_test_token(**changes) -> str:
    return jwt.encode(claims(**changes), TEST_KEY, algorithm="HS256")


def test_a_valid_test_token_gives_its_person():
    assert TestModeTokens().check(make_test_token(JANE)) == JANE


@pytest.mark.parametrize(
    "token",
    [
        make_test_token(JANE, expires_in=timedelta(minutes=-1)),
        make_test_token(JANE)[:-2] + "xx",
        signed_test_token(aud="anon"),
        signed_test_token(iss="https://someone-else.example/auth/v1"),
        signed_test_token(sub=None),
        make_test_token(JANE, key="another-key-that-is-long-enough-for-hs256"),
        "not a token",
    ],
    ids=["expired", "altered", "wrong audience", "wrong issuer", "no sub", "another key", "not a token"],
)
def test_bad_test_tokens_are_refused(token):
    with pytest.raises(BadToken):
        TestModeTokens().check(token)


def test_the_name_is_the_display_name_or_empty():
    alex = User(id="user-3", email="alex.morgan@example.com", name="")
    assert TestModeTokens().check(make_test_token(alex)).name == ""
    assert TestModeTokens().check(signed_test_token(user_metadata=None)).name == ""
    assert TestModeTokens().check(make_test_token(JANE)).name == "Jane Park"


@pytest.fixture
def supabase(monkeypatch):
    """Supabase's checks, with a signing key of our own instead of the project's,
    and no calls to Supabase."""
    private_key = ec.generate_private_key(ec.SECP256R1())
    tokens = SupabaseTokens(SUPABASE_URL)

    def signing_key(token: str):
        return jwt.PyJWK.from_dict(ECAlgorithm.to_jwk(private_key.public_key(), as_dict=True), "ES256")

    monkeypatch.setattr(tokens.keys, "get_signing_key_from_jwt", signing_key)
    monkeypatch.setattr(tokens.keys, "fetch_data", lambda: pytest.fail("Fetched Supabase's keys"))

    def sign(**changes) -> str:
        changes.setdefault("iss", f"{SUPABASE_URL}/auth/v1")
        return jwt.encode(claims(**changes), private_key, algorithm="ES256")

    return tokens, sign


def test_a_token_signed_with_the_projects_key_gives_its_person(supabase):
    tokens, sign = supabase
    assert tokens.check(sign()) == JANE


def test_supabase_refuses_a_test_token_without_fetching_keys(supabase):
    tokens, _ = supabase
    with pytest.raises(BadToken):
        tokens.check(make_test_token(JANE))


def test_supabase_allows_its_clock_to_be_a_little_ahead(supabase):
    # Supabase writes when the token was issued in whole seconds by its own clock,
    # so a token used at once can look issued in the future here.
    tokens, sign = supabase
    assert tokens.check(sign(iat=datetime.now(UTC) + timedelta(seconds=5))) == JANE
    with pytest.raises(BadToken):
        tokens.check(sign(iat=datetime.now(UTC) + timedelta(minutes=5)))


def test_supabase_refuses_another_projects_token(supabase):
    tokens, sign = supabase
    with pytest.raises(BadToken):
        tokens.check(sign(iss="https://another-project.supabase.example/auth/v1"))
    with pytest.raises(BadToken):
        tokens.check(sign(exp=datetime.now(UTC) - timedelta(minutes=1)))
