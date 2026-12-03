"""Activities: log, edit, delete and mark follow-ups done. The deal and contact
timelines, and the entries for recent activity."""

from sqlalchemy import Connection, func, insert, or_, select, update
from sqlalchemy import delete as sql_delete

from app.activities.schemas import ActivityIn, ActivityOut, ActivityPatch, TimelineEntry
from app.core import clock
from app.core.errors import Invalid, NotFound
from app.core.people import name_of, person, who, who_columns
from app.core.schemas import Ref
from app.tables import activities, contacts, deals, stage_changes

DONE_NEEDS_DATE = "Add a follow-up date before marking it done."


def _select():
    return select(
        activities,
        contacts.c.name.label("contact_name"),
        deals.c.name.label("deal_name"),
        *who_columns(activities),
    ).select_from(
        activities.outerjoin(contacts, activities.c.contact_id == contacts.c.id).outerjoin(
            deals, activities.c.deal_id == deals.c.id
        )
    )


def _out(row) -> ActivityOut:
    return ActivityOut(
        id=row.id,
        type=row.type,
        description=row.description,
        occurred_at=row.occurred_at,
        follow_up_date=row.follow_up_date,
        follow_up_done=row.follow_up_done,
        contact=Ref(id=row.contact_id, name=row.contact_name) if row.contact_id else None,
        deal=Ref(id=row.deal_id, name=row.deal_name) if row.deal_id else None,
        created_at=row.created_at,
        updated_at=row.updated_at,
        **who(row),
    )


def _get(conn: Connection, activity_id: int) -> ActivityOut:
    row = conn.execute(_select().where(activities.c.id == activity_id)).first()
    if row is None:
        raise NotFound("Activity")
    return _out(row)


def _exists(conn: Connection, table, record_id: int) -> bool:
    return conn.execute(select(table.c.id).where(table.c.id == record_id)).first() is not None


# ---------- Logging and editing ----------


def create_activity(conn: Connection, data: ActivityIn, by: str) -> ActivityOut:
    if (data.contact_id is None) == (data.deal_id is None):
        raise Invalid({"related": "Log the activity on one contact or one deal."})
    if data.contact_id is not None and not _exists(conn, contacts, data.contact_id):
        raise Invalid({"contact_id": "That contact doesn't exist."})
    if data.deal_id is not None and not _exists(conn, deals, data.deal_id):
        raise Invalid({"deal_id": "That deal doesn't exist."})
    if data.follow_up_done and data.follow_up_date is None:
        raise Invalid({"follow_up_done": DONE_NEEDS_DATE})
    now = clock.now()
    values = data.model_dump()
    values["occurred_at"] = data.occurred_at or now
    new_id = conn.execute(
        insert(activities)
        .values(**values, created_at=now, created_by=by, updated_at=now, updated_by=by)
        .returning(activities.c.id)
    ).scalar_one()
    return _get(conn, new_id)


def update_activity(conn: Connection, activity_id: int, data: ActivityPatch, by: str) -> ActivityOut:
    """Edits an activity, or ticks its follow-up done. Either counts as a change by the
    person, unless it changes nothing: then who last changed it and when stay as they were."""
    current = _get(conn, activity_id)
    values = data.sent()
    # Taking away the follow-up date also takes away "done".
    if "follow_up_date" in values and values["follow_up_date"] is None:
        values.setdefault("follow_up_done", False)
        if values["follow_up_done"]:
            raise Invalid({"follow_up_done": DONE_NEEDS_DATE})
    follow_up_date = values.get("follow_up_date", current.follow_up_date)
    if values.get("follow_up_done") and follow_up_date is None:
        raise Invalid({"follow_up_done": DONE_NEEDS_DATE})
    changed = {name: value for name, value in values.items() if getattr(current, name) != value}
    if changed:
        conn.execute(
            update(activities)
            .where(activities.c.id == activity_id)
            .values(**changed, updated_at=clock.now(), updated_by=by)
        )
    return _get(conn, activity_id)


def delete_activity(conn: Connection, activity_id: int) -> None:
    _get(conn, activity_id)
    conn.execute(sql_delete(activities).where(activities.c.id == activity_id))


# ---------- For deletes in other areas ----------


def count_for_deal(conn: Connection, deal_id: int) -> int:
    return conn.execute(select(func.count()).where(activities.c.deal_id == deal_id)).scalar_one()


def count_for_contact(conn: Connection, contact_id: int) -> int:
    """The contact's own activities, not those of their deals."""
    return conn.execute(select(func.count()).where(activities.c.contact_id == contact_id)).scalar_one()


def delete_for_deal(conn: Connection, deal_id: int) -> None:
    conn.execute(sql_delete(activities).where(activities.c.deal_id == deal_id))


def delete_for_contact(conn: Connection, contact_id: int) -> None:
    conn.execute(sql_delete(activities).where(activities.c.contact_id == contact_id))


# ---------- Timelines ----------


def _activity_entry(row) -> TimelineEntry:
    return TimelineEntry(
        kind="activity",
        id=row.id,
        at=row.occurred_at,
        type=row.type,
        description=row.description,
        follow_up_date=row.follow_up_date,
        follow_up_done=row.follow_up_done,
        deal=Ref(id=row.deal_id, name=row.deal_name) if row.deal_id else None,
        contact=Ref(id=row.contact_id, name=row.contact_name) if row.contact_id else None,
        **who(row),
    )


def _stage_change_select():
    return select(
        stage_changes,
        name_of(stage_changes.c.changed_by).label("changed_by_name"),
        deals.c.name.label("deal_name"),
        deals.c.main_contact_id,
        contacts.c.name.label("contact_name"),
    ).select_from(
        stage_changes.join(deals, stage_changes.c.deal_id == deals.c.id).outerjoin(
            contacts, deals.c.main_contact_id == contacts.c.id
        )
    )


def _stage_change_entry(row) -> TimelineEntry:
    return TimelineEntry(
        kind="stage_change",
        id=row.id,
        at=row.changed_at,
        from_stage=row.from_stage,
        to_stage=row.to_stage,
        created_by=person(row.changed_by, row.changed_by_name),
        deal=Ref(id=row.deal_id, name=row.deal_name),
        contact=Ref(id=row.main_contact_id, name=row.contact_name) if row.main_contact_id else None,
    )


def _newest_first(entries: list[TimelineEntry]) -> list[TimelineEntry]:
    # Ties are broken by id, newest first, so the order never changes between loads.
    return sorted(entries, key=lambda e: (e.at, e.id, e.kind), reverse=True)


def deal_timeline(conn: Connection, deal_id: int) -> list[TimelineEntry]:
    """The deal's activities and stage changes, newest first."""
    if not _exists(conn, deals, deal_id):
        raise NotFound("Deal")
    acts = conn.execute(_select().where(activities.c.deal_id == deal_id))
    changes = conn.execute(_stage_change_select().where(stage_changes.c.deal_id == deal_id))
    return _newest_first([_activity_entry(r) for r in acts] + [_stage_change_entry(r) for r in changes])


def contact_timeline(conn: Connection, contact_id: int) -> list[TimelineEntry]:
    """The contact's own activities, plus the activities and stage changes of every
    deal they're the main contact on, newest first."""
    if not _exists(conn, contacts, contact_id):
        raise NotFound("Contact")
    their_deals = select(deals.c.id).where(deals.c.main_contact_id == contact_id)
    acts = conn.execute(
        _select().where(or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals)))
    )
    changes = conn.execute(_stage_change_select().where(stage_changes.c.deal_id.in_(their_deals)))
    return _newest_first([_activity_entry(r) for r in acts] + [_stage_change_entry(r) for r in changes])


def recent_entries(conn: Connection, limit: int = 10) -> list[TimelineEntry]:
    """The latest activities and stage changes up to now, across all records."""
    now = clock.now()
    acts = conn.execute(
        _select()
        .where(activities.c.occurred_at <= now)
        .order_by(activities.c.occurred_at.desc(), activities.c.id.desc())
        .limit(limit)
    )
    changes = conn.execute(
        _stage_change_select()
        .where(stage_changes.c.changed_at <= now)
        .order_by(stage_changes.c.changed_at.desc(), stage_changes.c.id.desc())
        .limit(limit)
    )
    return _newest_first([_activity_entry(r) for r in acts] + [_stage_change_entry(r) for r in changes])[:limit]
