"""The top bar's search: organizations, contacts and deals whose name contains the
text, ignoring case, up to 5 of each. Names that start with the text come first,
then the rest, each A to Z.

Case is ignored with lower() on both databases. SQLite's own lower() only folds A
to Z, so app.core.db gives SQLite Python's, and "ÄGIR" finds "Ägir" on both.
"""

from sqlalchemy import Connection, Select, Table, case, func, select

from app.core.schemas import Ref
from app.search.schemas import ContactResult, DealResult, OrganizationResult, SearchResults
from app.tables import contacts, deals, organizations

LIMIT = 5


def search_text(q: str) -> str | None:
    """The text to look for, lowercased and without spaces at the ends. None when there's nothing left."""
    text = q.strip().lower()
    return text or None


def _matching(query: Select, table: Table, text: str) -> Select:
    """Rows whose name contains the text, with % and _ as plain characters."""
    name = func.lower(table.c.name)
    starts_first = case((name.startswith(text, autoescape=True), 0), else_=1)
    return query.where(name.contains(text, autoescape=True)).order_by(starts_first, name, table.c.id).limit(LIMIT)


def _ref(record_id: int | None, name: str | None) -> Ref | None:
    return Ref(id=record_id, name=name) if record_id is not None and name is not None else None


def search(conn: Connection, q: str) -> SearchResults:
    text = search_text(q)
    if text is None:
        return SearchResults()

    org_rows = conn.execute(
        _matching(select(organizations.c.id, organizations.c.name, organizations.c.industry), organizations, text)
    )
    contact_rows = conn.execute(
        _matching(
            select(
                contacts.c.id, contacts.c.name, contacts.c.organization_id, organizations.c.name.label("org_name")
            ).select_from(contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id)),
            contacts,
            text,
        )
    )
    deal_rows = conn.execute(
        _matching(
            select(
                deals.c.id, deals.c.name, deals.c.stage, deals.c.organization_id, organizations.c.name.label("org_name")
            ).select_from(deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id)),
            deals,
            text,
        )
    )
    return SearchResults(
        organizations=[OrganizationResult(id=r.id, name=r.name, industry=r.industry) for r in org_rows],
        contacts=[
            ContactResult(id=r.id, name=r.name, organization=_ref(r.organization_id, r.org_name)) for r in contact_rows
        ],
        deals=[
            DealResult(id=r.id, name=r.name, stage=r.stage, organization=_ref(r.organization_id, r.org_name))
            for r in deal_rows
        ],
    )
