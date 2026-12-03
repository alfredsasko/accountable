from fastapi import APIRouter, Response

from app.activities import service
from app.activities.schemas import ActivityIn, ActivityOut, ActivityPatch, TimelineEntry
from app.core.auth import CurrentUser
from app.core.db import Conn

router = APIRouter(tags=["activities"])


@router.post("/activities", response_model=ActivityOut, status_code=201)
def create_activity(data: ActivityIn, conn: Conn, user: CurrentUser):
    return service.create_activity(conn, data, user.id)


@router.patch("/activities/{activity_id}", response_model=ActivityOut)
def update_activity(activity_id: int, data: ActivityPatch, conn: Conn, user: CurrentUser):
    return service.update_activity(conn, activity_id, data, user.id)


@router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Conn):
    service.delete_activity(conn, activity_id)
    return Response(status_code=204)


@router.get("/deals/{deal_id}/timeline", response_model=list[TimelineEntry])
def deal_timeline(deal_id: int, conn: Conn):
    return service.deal_timeline(conn, deal_id)


@router.get("/contacts/{contact_id}/timeline", response_model=list[TimelineEntry])
def contact_timeline(contact_id: int, conn: Conn):
    return service.contact_timeline(conn, contact_id)
