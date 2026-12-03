"""Who is asking: checks the access token on every request and saves the person in users.

Supabase mode checks tokens against the Supabase project's public signing keys
(ES256 or RS256). Test mode checks them against TEST_KEY (HS256) instead, and
never talks to Supabase. Each mode accepts only its own algorithms, so a test
token can never pass outside test mode.
"""

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Annotated, Any

import jwt
from fastapi import Depends, HTTPException, Request
from sqlalchemy import Connection, insert, select, update
from sqlalchemy.exc import IntegrityError

from app.core import clock
from app.core.db import Conn
from app.tables import users

# TEST ONLY. Signs the made-up people's tokens in test mode, which only runs on
# SQLite and is never set on Render. It's in the repository on purpose, so the
# tests and CI need no secrets. It means nothing to Supabase.
TEST_KEY = "accountable-test-mode-only-not-a-secret-0123456789"
TEST_ISSUER = "accountable-test"
AUDIENCE = "authenticated"
# How far Supabase's clock and this server's may differ. Supabase writes the time a
# token was issued in whole seconds by its own clock, so with no allowance a token
# can look issued in the future here, and a person who has just signed in is refused.
CLOCK_LEEWAY = timedelta(seconds=30)


@dataclass(frozen=True)
class User:
    id: str
    email: str
    name: str  # the display name, empty when there isn't one


class BadToken(Exception):
    """A token that's missing, expired, altered or from somewhere else."""


class KeysUnavailable(Exception):
    """Supabase's signing keys couldn't be fetched, so the token can't be checked.
    Not a BadToken: an outage at Supabase mustn't sign anyone out."""


def _user(claims: dict[str, Any]) -> User:
    if not claims.get("sub"):
        raise BadToken("No sub")
    metadata = claims.get("user_metadata") or {}
    return User(id=claims["sub"], email=claims.get("email") or "", name=metadata.get("display_name") or "")


class TestModeTokens:
    """Tokens signed with TEST_KEY, for test mode."""

    __test__ = False  # not a pytest test class

    def check(self, token: str) -> User:
        try:
            claims = jwt.decode(
                token,
                TEST_KEY,
                algorithms=["HS256"],
                audience=AUDIENCE,
                issuer=TEST_ISSUER,
                options={"require": ["exp", "sub"]},
            )
        except jwt.PyJWTError as error:
            raise BadToken(str(error)) from error
        return _user(claims)


class SupabaseTokens:
    """Tokens from the Supabase project, checked against its public signing keys.
    The keys are fetched on the first check, so starting the app never needs Supabase,
    and kept for 5 minutes. Only the whole key set is kept, never single keys: PyJWT
    keeps those until restart, so a key Supabase withdrew would still be trusted."""

    def __init__(self, supabase_url: str):
        base = supabase_url.rstrip("/")
        self.issuer = f"{base}/auth/v1"
        self.keys = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", cache_keys=False)

    def check(self, token: str) -> User:
        try:
            # The algorithm is checked before any key is fetched, so a test token
            # (HS256) is refused without a call to Supabase.
            if jwt.get_unverified_header(token).get("alg") not in ("ES256", "RS256"):
                raise BadToken("Wrong algorithm")
            key = self.keys.get_signing_key_from_jwt(token)
            claims = jwt.decode(
                token,
                key,
                algorithms=["ES256", "RS256"],
                audience=AUDIENCE,
                issuer=self.issuer,
                leeway=CLOCK_LEEWAY,
                options={"require": ["exp", "sub"]},
            )
        except jwt.PyJWKClientConnectionError as error:
            raise KeysUnavailable(str(error)) from error
        except jwt.PyJWTError as error:
            raise BadToken(str(error)) from error
        return _user(claims)


def make_test_token(user: User, *, expires_in: timedelta = timedelta(hours=24), key: str = TEST_KEY) -> str:
    """A token for test mode, as Supabase would shape it. Expiry uses the real time,
    not the app's clock, which the tests move."""
    issued = datetime.now(UTC)
    claims = {
        "sub": user.id,
        "email": user.email,
        "user_metadata": {"display_name": user.name} if user.name else {},
        "aud": AUDIENCE,
        "iss": TEST_ISSUER,
        "iat": issued,
        "exp": issued + expires_in,
    }
    return jwt.encode(claims, key, algorithm="HS256")


def _checked_token(request: Request) -> User:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=401, detail="Not signed in")
    try:
        return request.app.state.tokens.check(token)
    except BadToken as error:
        raise HTTPException(status_code=401, detail="Not signed in") from error
    except KeysUnavailable as error:
        # A 401 would end the session in the browser, so an outage gets a 503,
        # which the frontend treats like any other server error and retries.
        raise HTTPException(status_code=503, detail="Can't check the sign-in right now. Try again.") from error


def save_person(conn: Connection, user: User) -> None:
    """Saves the person in users if they're new or their email or name changed.
    In a savepoint, so when two first requests race, the loser updates instead."""
    saved = conn.execute(select(users.c.email, users.c.name).where(users.c.id == user.id)).first()
    if saved is not None and (saved.email, saved.name) == (user.email, user.name):
        return
    values = {"email": user.email, "name": user.name, "updated_at": clock.now()}
    if saved is None:
        try:
            with conn.begin_nested():
                conn.execute(insert(users).values(id=user.id, **values))
            return
        except IntegrityError:
            pass
    conn.execute(update(users).where(users.c.id == user.id).values(**values))


def current_user(user: Annotated[User, Depends(_checked_token)], conn: Conn) -> User:
    """The person in the request's token. Every route but /health, /config and /test/* uses it."""
    save_person(conn, user)
    return user


CurrentUser = Annotated[User, Depends(current_user)]
