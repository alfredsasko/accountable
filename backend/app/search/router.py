from fastapi import APIRouter

from app.core.db import Conn
from app.search import service
from app.search.schemas import SearchResults

router = APIRouter(tags=["search"])


@router.get("/search", response_model=SearchResults)
def search(conn: Conn, q: str = ""):
    return service.search(conn, q)
