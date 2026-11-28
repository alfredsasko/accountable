"""POST /api/test/reset, for the end-to-end tests. main.py mounts it only when
ACCOUNTABLE_TEST=1, which only the end-to-end servers set."""

from fastapi import APIRouter

from app.core.db import Conn
from app.seed.generate import refill

router = APIRouter(prefix="/test", tags=["test"])


@router.post("/reset")
def reset_data(conn: Conn) -> dict[str, int]:
    return refill(conn)
