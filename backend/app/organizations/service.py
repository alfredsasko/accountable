"""Organizations: list, read, create, update, and delete with its preview."""

from sqlalchemy import Connection, and_, func, insert, select, update
from sqlalchemy import delete as sql_delete

from app.core import clock
from app.core.errors import NotFound
from app.deals.schemas import DealOut, deal_select
from app.deals.stages import OPEN_STAGES
from app.organizations.schemas import (
    OrganizationContact,
    OrganizationDeletePreview,
    OrganizationDetail,
    OrganizationIn,
    OrganizationOut,
    OrganizationPatch,
)
from app.tables import contacts, deals, organizations


def _with_figures():
    """Each organization with its number of contacts, open deals and open value."""
    open_deal = and_(deals.c.organization_id == organizations.c.id, deals.c.stage.in_(OPEN_STAGES))
    return select(
        organizations,
        select(func.count())
        .where(contacts.c.organization_id == organizations.c.id)
        .scalar_subquery()
        .label("contact_count"),
        select(func.count()).where(open_deal).scalar_subquery().label("open_deal_count"),
        select(func.coalesce(func.sum(deals.c.value), 0)).where(open_deal).scalar_subquery().label("open_value"),
    )


def _get(conn: Connection, organization_id: int) -> OrganizationOut:
    row = conn.execute(_with_figures().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise NotFound("Organization")
    return OrganizationOut.model_validate(row)


def exists(conn: Connection, organization_id: int) -> bool:
    return conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first() is not None


def list_organizations(conn: Connection) -> list[OrganizationOut]:
    rows = conn.execute(_with_figures().order_by(organizations.c.name, organizations.c.id))
    return [OrganizationOut.model_validate(row) for row in rows]


def get_organization(conn: Connection, organization_id: int) -> OrganizationDetail:
    base = _get(conn, organization_id)
    today = clock.today()
    contact_rows = conn.execute(
        select(contacts)
        .where(contacts.c.organization_id == organization_id)
        .order_by(contacts.c.name, contacts.c.id)
    )
    deal_rows = conn.execute(
        deal_select().where(deals.c.organization_id == organization_id).order_by(deals.c.name, deals.c.id)
    )
    org_deals = [DealOut.from_row(row, today) for row in deal_rows]
    won_value = sum(d.value for d in org_deals if d.stage == "won")
    return OrganizationDetail(
        **base.model_dump(),
        won_value=won_value,
        contacts=[OrganizationContact.model_validate(row) for row in contact_rows],
        deals=org_deals,
    )


def create_organization(conn: Connection, data: OrganizationIn) -> OrganizationOut:
    now = clock.now()
    result = conn.execute(insert(organizations).values(**data.model_dump(), created_at=now, updated_at=now))
    return _get(conn, result.inserted_primary_key[0])


def update_organization(conn: Connection, organization_id: int, data: OrganizationPatch) -> OrganizationOut:
    _get(conn, organization_id)
    values = data.sent()
    if values:
        conn.execute(
            update(organizations)
            .where(organizations.c.id == organization_id)
            .values(**values, updated_at=clock.now())
        )
    return _get(conn, organization_id)


def delete_preview(conn: Connection, organization_id: int) -> OrganizationDeletePreview:
    _get(conn, organization_id)
    count = lambda table: conn.execute(  # noqa: E731
        select(func.count()).select_from(table).where(table.c.organization_id == organization_id)
    ).scalar_one()
    return OrganizationDeletePreview(contacts=count(contacts), deals=count(deals))


def delete_organization(conn: Connection, organization_id: int) -> OrganizationDeletePreview:
    """Keeps the organization's contacts and deals, with no organization."""
    preview = delete_preview(conn, organization_id)
    now = clock.now()
    for table in (contacts, deals):
        conn.execute(
            update(table).where(table.c.organization_id == organization_id).values(organization_id=None, updated_at=now)
        )
    conn.execute(sql_delete(organizations).where(organizations.c.id == organization_id))
    return preview
