"""Contacts: list, read, create, update, make a customer, and delete with its preview."""

from sqlalchemy import Connection, func, insert, select, update
from sqlalchemy import delete as sql_delete

from app.activities import service as activities_service
from app.contacts.schemas import ContactDeletePreview, ContactDetail, ContactIn, ContactOut, ContactPatch
from app.core import clock
from app.core.db import lock_deals
from app.core.errors import Invalid, NotFound
from app.core.people import who_columns
from app.core.schemas import Ref
from app.deals.schemas import DealOut, deal_select
from app.history import service as history
from app.tables import contacts, deals, organizations


def _select():
    return select(contacts, organizations.c.name.label("organization_name"), *who_columns(contacts)).select_from(
        contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)
    )


def _get(conn: Connection, contact_id: int) -> ContactOut:
    row = conn.execute(_select().where(contacts.c.id == contact_id)).first()
    if row is None:
        raise NotFound("Contact")
    return ContactOut.from_row(row)


def _check_organization(conn: Connection, organization_id: int | None) -> None:
    if organization_id is None:
        return
    found = conn.execute(select(organizations.c.id).where(organizations.c.id == organization_id)).first()
    if found is None:
        raise Invalid({"organization_id": "That organization doesn't exist."})


def exists(conn: Connection, contact_id: int) -> bool:
    return conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id)).first() is not None


def list_contacts(conn: Connection, status: str | None = None) -> list[ContactOut]:
    query = _select().order_by(contacts.c.name, contacts.c.id)
    if status is not None:
        query = query.where(contacts.c.status == status)
    return [ContactOut.from_row(row) for row in conn.execute(query)]


def get_contact(conn: Connection, contact_id: int) -> ContactDetail:
    base = _get(conn, contact_id)
    today = clock.today()
    rows = conn.execute(deal_select().where(deals.c.main_contact_id == contact_id).order_by(deals.c.name, deals.c.id))
    return ContactDetail(**base.model_dump(), deals=[DealOut.from_row(row, today) for row in rows])


def create_contact(conn: Connection, data: ContactIn, by: str) -> ContactOut:
    _check_organization(conn, data.organization_id)
    now = clock.now()
    new_id = conn.execute(
        insert(contacts)
        .values(**data.model_dump(), created_at=now, created_by=by, updated_at=now, updated_by=by)
        .returning(contacts.c.id)
    ).scalar_one()
    return _get(conn, new_id)


def update_contact(conn: Connection, contact_id: int, data: ContactPatch, by: str) -> ContactOut:
    before = history.snapshot(conn, "contact", contact_id)
    sent = data.sent()
    if "organization_id" in sent:
        _check_organization(conn, sent["organization_id"])
    values = history.differing(before, sent)
    if values:
        now = clock.now()
        conn.execute(
            update(contacts).where(contacts.c.id == contact_id).values(**values, updated_at=now, updated_by=by)
        )
        history.add(conn, "contact", contact_id, list(values), by, now)
    return _get(conn, contact_id)


def make_customer(conn: Connection, contact_id: int, by: str) -> Ref | None:
    """Makes the contact a customer, as a change by the person who won their deal.
    Returns them only if their status changed."""
    contact = _get(conn, contact_id)
    if contact.status == "customer":
        return None
    now = clock.now()
    conn.execute(
        update(contacts).where(contacts.c.id == contact_id).values(status="customer", updated_at=now, updated_by=by)
    )
    history.add(conn, "contact", contact_id, ["status"], by, now)
    return Ref(id=contact.id, name=contact.name)


def delete_preview(conn: Connection, contact_id: int) -> ContactDeletePreview:
    _get(conn, contact_id)
    deal_count = conn.execute(
        select(func.count()).select_from(deals).where(deals.c.main_contact_id == contact_id)
    ).scalar_one()
    return ContactDeletePreview(deals=deal_count, activities=activities_service.count_for_contact(conn, contact_id))


def delete_contact(conn: Connection, contact_id: int, by: str) -> ContactDeletePreview:
    """Keeps the contact's deals with no main contact, and deletes their own activities.
    Unlinking the deals counts as a change by the person who deleted the contact."""
    lock_deals(conn)
    # Locked until it's gone, so nothing can be linked to it meanwhile.
    conn.execute(select(contacts.c.id).where(contacts.c.id == contact_id).with_for_update())
    preview = delete_preview(conn, contact_id)
    now = clock.now()
    # Only the deals this update unlinked, not one someone moved elsewhere meanwhile.
    unlinked = (
        conn.execute(
            update(deals)
            .where(deals.c.main_contact_id == contact_id)
            .values(main_contact_id=None, updated_at=now, updated_by=by)
            .returning(deals.c.id)
        )
        .scalars()
        .all()
    )
    for deal_id in unlinked:
        history.add(conn, "deal", deal_id, ["main_contact_id"], by, now)
    history.forget(conn, "contact", [contact_id])
    activities_service.delete_for_contact(conn, contact_id)
    conn.execute(sql_delete(contacts).where(contacts.c.id == contact_id))
    return preview
