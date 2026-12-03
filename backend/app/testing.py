"""Test mode only: POST /api/test/reset and POST /api/test/sign-in. main.py mounts
them only when ACCOUNTABLE_TEST=1, which only the tests and `npm run dev:test` set."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.core.auth import User, make_test_token
from app.core.db import Conn
from app.seed.generate import refill

router = APIRouter(prefix="/test", tags=["test"])

# Made-up people for the test sign-in. Alex has no display name, so the email shows instead.
PEOPLE = [
    User(id="00000000-0000-4000-8000-000000000001", email="jane.park@example.com", name="Jane Park"),
    User(id="00000000-0000-4000-8000-000000000002", email="sam.lee@example.com", name="Sam Lee"),
    User(id="00000000-0000-4000-8000-000000000003", email="alex.morgan@example.com", name=""),
]
TEST_PASSWORD = "test-password"


class SignInIn(BaseModel):
    email: str
    password: str


class SessionUser(BaseModel):
    id: str
    email: str
    name: str


class TestSession(BaseModel):
    __test__ = False  # not a pytest test class

    access_token: str
    user: SessionUser


@router.post("/reset")
def reset_data(conn: Conn) -> dict[str, int]:
    return refill(conn)


@router.post("/sign-in")
def sign_in(data: SignInIn) -> TestSession:
    person = next((p for p in PEOPLE if p.email == data.email.strip().lower()), None)
    if person is None or data.password != TEST_PASSWORD:
        raise HTTPException(status_code=401, detail="Wrong email or password.")
    user = SessionUser(id=person.id, email=person.email, name=person.name)
    return TestSession(access_token=make_test_token(person), user=user)
