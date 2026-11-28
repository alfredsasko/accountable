from fastapi import APIRouter

from app.core.db import Conn
from app.dashboard import service
from app.dashboard.schemas import Dashboard, FollowUpKey, PeriodKey

router = APIRouter(tags=["dashboard"])


@router.get("/dashboard", response_model=Dashboard)
def get_dashboard(conn: Conn, period: PeriodKey = "qtd", follow_ups: FollowUpKey = "week"):
    return service.dashboard(conn, period, follow_ups)
