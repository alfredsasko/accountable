"""Contacts: list, read, create, update, make a customer, and delete with its preview."""

from sqlalchemy import Connection, func, insert, select, update
from sqlalchemy import delete as sql_delete

from app.activities import service as activities_service
from app.contacts.schemas import ContactDeletePreview, ContactDetail, ContactIn, ContactOut, ContactPatch
from app.core import clock
from app.core.errors import Invalid, NotFound
from app.core.schemas import Ref
from app.deals.schemas import DealOut, deal_select
from app.tables import contacts, deals, organizations


def _select():
    return select(contacts, organizations.c.name.label("organization_name")).select_from(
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


def create_contact(conn: Connection, data: ContactIn) -> ContactOut:
    _check_organization(conn, data.organization_id)
    now = clock.now()
    new_id = conn.execute(
        insert(contacts).values(**data.model_dump(), created_at=now, updated_at=now).returning(contacts.c.id)
    ).scalar_one()
    return _get(conn, new_id)


def update_contact(conn: Connection, contact_id: int, data: ContactPatch) -> ContactOut:
    _get(conn, contact_id)
    values = data.sent()
    if "organization_id" in values:
        _check_organization(conn, values["organization_id"])
    if values:
        conn.execute(update(contacts).where(contacts.c.id == contact_id).values(**values, updated_at=clock.now()))
    return _get(conn, contact_id)


def make_customer(conn: Connection, contact_id: int) -> Ref | None:
    """Makes the contact a customer. Returns them only if their status changed."""
    contact = _get(conn, contact_id)
    if contact.status == "customer":
        return None
    conn.execute(update(contacts).where(contacts.c.id == contact_id).values(status="customer", updated_at=clock.now()))
    return Ref(id=contact.id, name=contact.name)


def delete_preview(conn: Connection, contact_id: int) -> ContactDeletePreview:
    _get(conn, contact_id)
    deal_count = conn.execute(
        select(func.count()).select_from(deals).where(deals.c.main_contact_id == contact_id)
    ).scalar_one()
    return ContactDeletePreview(deals=deal_count, activities=activities_service.count_for_contact(conn, contact_id))


def delete_contact(conn: Connection, contact_id: int) -> ContactDeletePreview:
    """Keeps the contact's deals with no main contact, and deletes their own activities."""
    preview = delete_preview(conn, contact_id)
    conn.execute(
        update(deals).where(deals.c.main_contact_id == contact_id).values(main_contact_id=None, updated_at=clock.now())
    )
    activities_service.delete_for_contact(conn, contact_id)
    conn.execute(sql_delete(contacts).where(contacts.c.id == contact_id))
    return preview
