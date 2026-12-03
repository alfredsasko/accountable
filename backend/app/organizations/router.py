from fastapi import APIRouter, Response

from app.core.auth import CurrentUser
from app.core.db import Conn
from app.organizations import service
from app.organizations.schemas import (
    OrganizationDeletePreview,
    OrganizationDetail,
    OrganizationIn,
    OrganizationOut,
    OrganizationPatch,
)

router = APIRouter(prefix="/organizations", tags=["organizations"])


@router.get("", response_model=list[OrganizationOut])
def list_organizations(conn: Conn):
    return service.list_organizations(conn)


@router.get("/{organization_id}", response_model=OrganizationDetail)
def get_organization(organization_id: int, conn: Conn):
    return service.get_organization(conn, organization_id)


@router.post("", response_model=OrganizationOut, status_code=201)
def create_organization(data: OrganizationIn, conn: Conn, user: CurrentUser):
    return service.create_organization(conn, data, user.id)


@router.patch("/{organization_id}", response_model=OrganizationOut)
def update_organization(organization_id: int, data: OrganizationPatch, conn: Conn, user: CurrentUser):
    return service.update_organization(conn, organization_id, data, user.id)


@router.get("/{organization_id}/delete-preview", response_model=OrganizationDeletePreview)
def delete_preview(organization_id: int, conn: Conn):
    return service.delete_preview(conn, organization_id)


@router.delete("/{organization_id}", status_code=204)
def delete_organization(organization_id: int, conn: Conn, user: CurrentUser):
    service.delete_organization(conn, organization_id, user.id)
    return Response(status_code=204)
