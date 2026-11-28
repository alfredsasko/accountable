from fastapi import APIRouter, Response

from app.contacts import service
from app.contacts.schemas import ContactDeletePreview, ContactDetail, ContactIn, ContactOut, ContactPatch, Status
from app.core.db import Conn

router = APIRouter(prefix="/contacts", tags=["contacts"])


@router.get("", response_model=list[ContactOut])
def list_contacts(conn: Conn, status: Status | None = None):
    return service.list_contacts(conn, status)


@router.get("/{contact_id}", response_model=ContactDetail)
def get_contact(contact_id: int, conn: Conn):
    return service.get_contact(conn, contact_id)


@router.post("", response_model=ContactOut, status_code=201)
def create_contact(data: ContactIn, conn: Conn):
    return service.create_contact(conn, data)


@router.patch("/{contact_id}", response_model=ContactOut)
def update_contact(contact_id: int, data: ContactPatch, conn: Conn):
    return service.update_contact(conn, contact_id, data)


@router.get("/{contact_id}/delete-preview", response_model=ContactDeletePreview)
def delete_preview(contact_id: int, conn: Conn):
    return service.delete_preview(conn, contact_id)


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Conn):
    service.delete_contact(conn, contact_id)
    return Response(status_code=204)
