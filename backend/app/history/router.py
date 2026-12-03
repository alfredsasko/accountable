from fastapi import APIRouter

from app.core.db import Conn
from app.history import service
from app.history.schemas import HistoryEntry

router = APIRouter(tags=["history"])


@router.get("/organizations/{record_id}/history", response_model=list[HistoryEntry])
def organization_history(record_id: int, conn: Conn):
    return service.history(conn, "organization", record_id)


@router.get("/contacts/{record_id}/history", response_model=list[HistoryEntry])
def contact_history(record_id: int, conn: Conn):
    return service.history(conn, "contact", record_id)


@router.get("/deals/{record_id}/history", response_model=list[HistoryEntry])
def deal_history(record_id: int, conn: Conn):
    return service.history(conn, "deal", record_id)
