"""The history of each organization, contact and deal: every save that changed it,
newest first, with when, who and which fields, then when it was added and by whom.

The areas call snapshot() before a save and note() after it, or add() when they
know what changed. A save that changes nothing leaves no entry."""

from datetime import datetime
from typing import Literal

from sqlalchemy import Connection, Table, delete, insert, select

from app.core.errors import NotFound
from app.core.people import name_of, person
from app.history.schemas import HistoryEntry
from app.tables import changes, contacts, deals, organizations

Kind = Literal["organization", "contact", "deal"]

# The fields each record's history follows, in its form's order. A deal's place
# in its column isn't shown, so reordering a column leaves no entry.
SHOWN: dict[Kind, tuple[str, ...]] = {
    "organization": ("name", "website", "industry", "notes"),
    "contact": ("name", "email", "phone", "job_title", "organization_id", "status"),
    "deal": ("name", "organization_id", "main_contact_id", "stage", "value", "probability", "close_date"),
}
_TABLES: dict[Kind, Table] = {"organization": organizations, "contact": contacts, "deal": deals}
_NOT_FOUND: dict[Kind, str] = {"organization": "Organization", "contact": "Contact", "deal": "Deal"}


def snapshot(conn: Connection, kind: Kind, record_id: int) -> dict:
    """The record's shown fields as they are now."""
    table = _TABLES[kind]
    row = conn.execute(select(*(table.c[f] for f in SHOWN[kind])).where(table.c.id == record_id)).first()
    if row is None:
        raise NotFound(_NOT_FOUND[kind])
    return dict(row._mapping)


def differing(before: dict, values: dict) -> dict:
    """The values that differ from the record's, so a save that changes nothing
    changes nothing, not even who last changed it."""
    return {name: value for name, value in values.items() if before.get(name) != value}


def add(conn: Connection, kind: Kind, record_id: int, fields: list[str], by: str, at: datetime) -> None:
    """Keeps an entry naming the fields a save changed. Fields the history doesn't follow are left out."""
    shown = [f for f in SHOWN[kind] if f in fields]
    if shown:
        conn.execute(
            insert(changes).values(
                record_type=kind, record_id=record_id, changed_at=at, changed_by=by, fields=",".join(shown)
            )
        )


def note(conn: Connection, kind: Kind, record_id: int, before: dict, by: str) -> None:
    """After a save: keeps an entry for the fields that differ from before, at the
    time the record was last changed."""
    after = snapshot(conn, kind, record_id)
    fields = [f for f in SHOWN[kind] if before[f] != after[f]]
    if fields:
        table = _TABLES[kind]
        at = conn.execute(select(table.c.updated_at).where(table.c.id == record_id)).scalar_one()
        add(conn, kind, record_id, fields, by, at)


def forget(conn: Connection, kind: Kind, record_ids: list[int]) -> None:
    """Deletes the history of deleted records."""
    conn.execute(delete(changes).where(changes.c.record_type == kind, changes.c.record_id.in_(record_ids)))


def history(conn: Connection, kind: Kind, record_id: int) -> list[HistoryEntry]:
    table = _TABLES[kind]
    record = conn.execute(
        select(table.c.created_at, table.c.created_by, name_of(table.c.created_by).label("created_by_name")).where(
            table.c.id == record_id
        )
    ).first()
    if record is None:
        raise NotFound(_NOT_FOUND[kind])
    rows = conn.execute(
        select(changes, name_of(changes.c.changed_by).label("changed_by_name"))
        .where(changes.c.record_type == kind, changes.c.record_id == record_id)
        .order_by(changes.c.changed_at.desc(), changes.c.id.desc())
    )
    entries = [
        HistoryEntry(
            action="changed",
            at=row.changed_at,
            by=person(row.changed_by, row.changed_by_name),
            fields=row.fields.split(","),
        )
        for row in rows
    ]
    added = HistoryEntry(
        action="added", at=record.created_at, by=person(record.created_by, record.created_by_name), fields=[]
    )
    return [*entries, added]
