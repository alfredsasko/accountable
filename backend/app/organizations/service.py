"""Organizations: list, read, create, update, and delete with its preview."""

from sqlalchemy import Connection, and_, func, insert, select, update
from sqlalchemy import delete as sql_delete

from app.core import clock
from app.core.db import lock_deals
from app.core.errors import NotFound
from app.core.people import who, who_columns
from app.deals.schemas import DealOut, deal_select
from app.deals.stages import OPEN_STAGES
from app.history import service as history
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
        *who_columns(organizations),
    )


def _get(conn: Connection, organization_id: int) -> OrganizationOut:
    row = conn.execute(_with_figures().where(organizations.c.id == organization_id)).first()
    if row is None:
        raise NotFound("Organization")
    return _out(row)


def _out(row) -> OrganizationOut:
    return OrganizationOut.model_validate({**row._mapping, **who(row)})


def exists(conn: Connection, organization_id: int) -> bool:
    return conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first() is not None


def list_organizations(conn: Connection) -> list[OrganizationOut]:
    rows = conn.execute(_with_figures().order_by(organizations.c.name, organizations.c.id))
    return [_out(row) for row in rows]


def get_organization(conn: Connection, organization_id: int) -> OrganizationDetail:
    base = _get(conn, organization_id)
    today = clock.today()
    contact_rows = conn.execute(
        select(contacts).where(contacts.c.organization_id == organization_id).order_by(contacts.c.name, contacts.c.id)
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


def create_organization(conn: Connection, data: OrganizationIn, by: str) -> OrganizationOut:
    now = clock.now()
    new_id = conn.execute(
        insert(organizations)
        .values(**data.model_dump(), created_at=now, created_by=by, updated_at=now, updated_by=by)
        .returning(organizations.c.id)
    ).scalar_one()
    return _get(conn, new_id)


def update_organization(conn: Connection, organization_id: int, data: OrganizationPatch, by: str) -> OrganizationOut:
    values = history.differing(history.snapshot(conn, "organization", organization_id), data.sent())
    if values:
        now = clock.now()
        conn.execute(
            update(organizations)
            .where(organizations.c.id == organization_id)
            .values(**values, updated_at=now, updated_by=by)
        )
        history.add(conn, "organization", organization_id, list(values), by, now)
    return _get(conn, organization_id)


def delete_preview(conn: Connection, organization_id: int) -> OrganizationDeletePreview:
    _get(conn, organization_id)
    count = lambda table: conn.execute(
        select(func.count()).select_from(table).where(table.c.organization_id == organization_id)
    ).scalar_one()
    return OrganizationDeletePreview(contacts=count(contacts), deals=count(deals))


def delete_organization(conn: Connection, organization_id: int, by: str) -> OrganizationDeletePreview:
    """Keeps the organization's contacts and deals, with no organization. Unlinking
    them counts as a change by the person who deleted it."""
    lock_deals(conn)
    # Locked until it's gone, so nothing can be linked to it meanwhile: the database
    # would unlink that record itself, with no history entry.
    conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id).with_for_update())
    preview = delete_preview(conn, organization_id)
    now = clock.now()
    for kind, table in (("contact", contacts), ("deal", deals)):
        # Only the records this update unlinked, not one someone moved elsewhere meanwhile.
        unlinked = (
            conn.execute(
                update(table)
                .where(table.c.organization_id == organization_id)
                .values(organization_id=None, updated_at=now, updated_by=by)
                .returning(table.c.id)
            )
            .scalars()
            .all()
        )
        for record_id in unlinked:
            history.add(conn, kind, record_id, ["organization_id"], by, now)
    history.forget(conn, "organization", [organization_id])
    conn.execute(sql_delete(organizations).where(organizations.c.id == organization_id))
    return preview
