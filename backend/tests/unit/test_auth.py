"""Checking access tokens, in test mode and against Supabase's keys."""

from datetime import UTC, datetime, timedelta

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import ec, rsa

from app.core.auth import (
    AUDIENCE,
    TEST_ISSUER,
    TEST_KEY,
    BadToken,
    KeysUnavailable,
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


# The project's signing keys, as Supabase would publish them: one of each kind the
# app accepts. Made once, since an RSA key takes a moment.
PROJECT_KEYS = {"ES256": ec.generate_private_key(ec.SECP256R1()), "RS256": rsa.generate_private_key(65537, 2048)}
PROJECT_JWKS = {
    "keys": [
        {**jwt.get_algorithm_by_name(alg).to_jwk(key.public_key(), as_dict=True), "kid": alg, "alg": alg, "use": "sig"}
        for alg, key in PROJECT_KEYS.items()
    ]
}


def supabase_token(alg: str = "ES256", key=None, kid: str | None = None, **changes) -> str:
    """A token shaped like Supabase's, signed with the project's key unless another is given."""
    changes.setdefault("iss", f"{SUPABASE_URL}/auth/v1")
    return jwt.encode(claims(**changes), key or PROJECT_KEYS[alg], algorithm=alg, headers={"kid": kid or alg})


def with_payload_of(token: str, other: str) -> str:
    """The token's signature on another token's claims: someone changed who it's for."""
    header, _, signature = token.split(".")
    return f"{header}.{other.split('.')[1]}.{signature}"


@pytest.fixture
def supabase(monkeypatch):
    """Supabase's checks against PROJECT_JWKS instead of the project's keys, with no
    calls to Supabase. Returns the checks and the list of key fetches."""
    tokens = SupabaseTokens(SUPABASE_URL)
    fetches = []

    def fetch_keys():
        fetches.append(1)
        return PROJECT_JWKS

    monkeypatch.setattr(tokens.keys, "fetch_data", fetch_keys)
    return tokens, fetches


@pytest.mark.parametrize("alg", ["ES256", "RS256"])
def test_a_token_signed_with_the_projects_key_gives_its_person(supabase, alg):
    tokens, _ = supabase
    assert tokens.check(supabase_token(alg)) == JANE


@pytest.mark.parametrize(
    "token",
    [
        supabase_token(exp=datetime.now(UTC) - timedelta(minutes=1)),
        supabase_token(exp=None),
        supabase_token(aud="anon"),
        supabase_token(iss="https://another-project.supabase.example/auth/v1"),
        supabase_token(sub=None),
        with_payload_of(supabase_token(), supabase_token(sub="user-2")),
        supabase_token(key=ec.generate_private_key(ec.SECP256R1())),
        supabase_token(kid="a-key-the-project-doesnt-have"),
        "not a token",
    ],
    ids=[
        "expired",
        "no expiry",
        "wrong audience",
        "another project",
        "no sub",
        "altered",
        "another key",
        "unknown key id",
        "not a token",
    ],
)
def test_supabase_refuses_a_bad_token(supabase, token):
    tokens, _ = supabase
    with pytest.raises(BadToken):
        tokens.check(token)


@pytest.mark.parametrize(
    "token",
    [
        make_test_token(JANE),
        jwt.encode(claims(iss=f"{SUPABASE_URL}/auth/v1"), "", algorithm="none"),
    ],
    ids=["test token (HS256)", "unsigned (none)"],
)
def test_supabase_refuses_other_algorithms_without_fetching_keys(supabase, token):
    tokens, fetches = supabase
    with pytest.raises(BadToken):
        tokens.check(token)
    assert fetches == []


def test_supabase_allows_its_clock_to_be_a_little_ahead(supabase):
    # Supabase writes when the token was issued in whole seconds by its own clock,
    # so a token used at once can look issued in the future here.
    tokens, _ = supabase
    assert tokens.check(supabase_token(iat=datetime.now(UTC) + timedelta(seconds=5))) == JANE
    with pytest.raises(BadToken):
        tokens.check(supabase_token(iat=datetime.now(UTC) + timedelta(minutes=5)))


def test_supabase_stops_trusting_a_key_once_it_is_withdrawn(supabase, monkeypatch):
    # A compromised key is withdrawn from the project's key set. Once the kept key set
    # runs out (5 minutes), a token signed with it must be refused, even by a server
    # that has used the key before.
    tokens, _ = supabase
    assert tokens.check(supabase_token("RS256")) == JANE
    without_rs256 = {"keys": [key for key in PROJECT_JWKS["keys"] if key["kid"] != "RS256"]}
    monkeypatch.setattr(tokens.keys, "fetch_data", lambda: without_rs256)
    assert tokens.keys.jwk_set_cache is not None
    monkeypatch.setattr(tokens.keys.jwk_set_cache, "lifespan", 0)  # the kept key set has run out

    with pytest.raises(BadToken):
        tokens.check(supabase_token("RS256"))
    assert tokens.check(supabase_token("ES256")) == JANE


def test_supabase_keys_that_cant_be_fetched_arent_a_bad_token(supabase, monkeypatch):
    # A bad token signs the person out, so an outage at Supabase mustn't look like one.
    tokens, _ = supabase

    def supabase_down():
        raise jwt.PyJWKClientConnectionError("Fail to fetch data from the url")

    monkeypatch.setattr(tokens.keys, "fetch_data", supabase_down)
    with pytest.raises(KeysUnavailable):
        tokens.check(supabase_token())
