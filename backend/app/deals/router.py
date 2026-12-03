from fastapi import APIRouter, Response

from app.core.auth import CurrentUser
from app.core.db import Conn
from app.deals import service
from app.deals.schemas import Board, DealDeletePreview, DealIn, DealOut, DealPatch, DealSaved, MoveIn, MoveOut

router = APIRouter(tags=["deals"])


@router.get("/deals", response_model=list[DealOut])
def list_deals(conn: Conn):
    return service.list_deals(conn)


@router.get("/deals/{deal_id}", response_model=DealOut)
def get_deal(deal_id: int, conn: Conn):
    return service.get_deal(conn, deal_id)


@router.post("/deals", response_model=DealOut, status_code=201)
def create_deal(data: DealIn, conn: Conn, user: CurrentUser):
    return service.create_deal(conn, data, user.id)


@router.patch("/deals/{deal_id}", response_model=DealSaved)
def update_deal(deal_id: int, data: DealPatch, conn: Conn, user: CurrentUser):
    return service.update_deal(conn, deal_id, data, user.id)


@router.post("/deals/{deal_id}/move", response_model=MoveOut)
def move_deal(deal_id: int, data: MoveIn, conn: Conn, user: CurrentUser):
    return service.move_deal(conn, deal_id, data, user.id)


@router.get("/deals/{deal_id}/delete-preview", response_model=DealDeletePreview)
def delete_preview(deal_id: int, conn: Conn):
    return service.delete_preview(conn, deal_id)


@router.delete("/deals/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Conn):
    service.delete_deal(conn, deal_id)
    return Response(status_code=204)


@router.get("/pipeline", response_model=Board)
def get_pipeline(conn: Conn):
    return service.board(conn)
