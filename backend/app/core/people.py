"""Who added and last changed a record, as {id, name}. The name is worked out in
the query: the person's display name, or their email if it's empty."""

from sqlalchemy import ColumnElement, Table, func, select

from app.core.schemas import Model
from app.tables import users


class Person(Model):
    id: str
    name: str


def display_name(name: ColumnElement, email: ColumnElement) -> ColumnElement:
    """The display name, or the email when the name is empty."""
    return func.coalesce(func.nullif(name, ""), email)


def name_of(person_id: ColumnElement):
    """The person's name, as a column to add to a select."""
    return select(display_name(users.c.name, users.c.email)).where(users.c.id == person_id).scalar_subquery()


def who_columns(table: Table) -> list:
    """The names of who added and last changed each row, to add to a select on the table."""
    return [
        name_of(table.c.created_by).label("created_by_name"),
        name_of(table.c.updated_by).label("updated_by_name"),
    ]


def person(person_id: str | None, name: str | None) -> Person | None:
    """The person, or None when nobody was recorded."""
    return Person(id=person_id, name=name or "") if person_id else None


def who(row) -> dict:
    """created_by and updated_by for a record's model, from a row with who_columns()."""
    return {
        "created_by": person(row.created_by, row.created_by_name),
        "updated_by": person(row.updated_by, row.updated_by_name),
    }
