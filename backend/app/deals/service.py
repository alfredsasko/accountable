"""Deals: list, read, create, update, stage changes, board positions, the board,
and delete with its preview.

change_stage() is the only code that changes a deal's stage.
"""

from datetime import date

from sqlalchemy import Connection, bindparam, func, insert, select, update
from sqlalchemy import delete as sql_delete

from app.activities import service as activities_service
from app.contacts import service as contacts_service
from app.core import clock
from app.core.db import lock_deals
from app.core.errors import Invalid, NotFound
from app.dashboard.periods import quarter_end, quarter_start
from app.deals.schemas import (
    Board,
    BoardSummary,
    Column,
    DealDeletePreview,
    DealIn,
    DealOut,
    DealPatch,
    DealSaved,
    Effects,
    MoveIn,
    MoveOut,
    deal_select,
)
from app.deals.stages import CLOSED_STAGES, OPEN_STAGES, STAGES, USUAL_PROBABILITY, total_expected_revenue
from app.history import service as history
from app.organizations import service as organizations_service
from app.tables import deals, stage_changes

CLOSED_NEEDS_DATE = "A won or lost deal needs a close date."

# ---------- Reading ----------


def _row(conn: Connection, deal_id: int, *, lock: bool = False):
    """The deal. With lock, nobody else can change it until this save commits, so
    what the save checks and records is what it changes."""
    query = deal_select().where(deals.c.id == deal_id)
    if lock:
        query = query.with_for_update(of=deals)
    row = conn.execute(query).first()
    if row is None:
        raise NotFound("Deal")
    return row


def _get(conn: Connection, deal_id: int) -> DealOut:
    return DealOut.from_row(_row(conn, deal_id), clock.today())


def list_deals(conn: Connection) -> list[DealOut]:
    today = clock.today()
    return [DealOut.from_row(row, today) for row in conn.execute(deal_select().order_by(deals.c.id))]


def get_deal(conn: Connection, deal_id: int) -> DealOut:
    return _get(conn, deal_id)


# ---------- Links ----------


def _check_links(conn: Connection, values: dict) -> None:
    errors = {}
    org_id = values.get("organization_id")
    if org_id is not None and not organizations_service.exists(conn, org_id):
        errors["organization_id"] = "That organization doesn't exist."
    contact_id = values.get("main_contact_id")
    if contact_id is not None and not contacts_service.exists(conn, contact_id):
        errors["main_contact_id"] = "That contact doesn't exist."
    if errors:
        raise Invalid(errors)


# ---------- Board positions ----------


def shown_on_board(stage: str, close_date: date | None, today: date) -> bool:
    """Open deals always show. Won and Lost show this quarter's deals only."""
    if stage in OPEN_STAGES:
        return True
    return close_date is not None and quarter_start(today) <= close_date <= quarter_end(today)


def _place(conn: Connection, deal_id: int, stage: str, index: int | None) -> None:
    """Puts the deal in its stage's order and renumbers that stage from 0.

    With no index, the deal goes to the top. An index counts the cards the board
    shows in the column, so for Won and Lost it counts this quarter's cards only.
    The deal goes just before the card at that index, or just after the last
    card shown. The caller holds lock_deals(), so the column can't change meanwhile,
    even when it's empty.
    """
    rows = conn.execute(
        select(deals.c.id, deals.c.close_date)
        .where(deals.c.stage == stage, deals.c.id != deal_id)
        .order_by(deals.c.position, deals.c.id)
    ).all()
    ids = [row.id for row in rows]
    slot = 0
    if index is not None:
        today = clock.today()
        shown = [row.id for row in rows if shown_on_board(stage, row.close_date, today)]
        if index < len(shown):
            slot = ids.index(shown[index])
        elif shown:
            slot = ids.index(shown[-1]) + 1
    ids.insert(slot, deal_id)
    conn.execute(
        update(deals).where(deals.c.id == bindparam("deal_id")).values(position=bindparam("new_position")),
        [{"deal_id": i, "new_position": n} for n, i in enumerate(ids)],
    )


# ---------- Stage changes ----------


def change_stage(conn: Connection, deal_id: int, new_stage: str, by: str, index: int | None = None) -> Effects:
    """The only code that changes a deal's stage. Its effects count as changes by
    the person making it (by).

    A move within the same stage changes only the position. A new stage:
    1. takes the stage's usual probability
    2. records a stage change
    3. at Won or Lost, sets the close date to today
    4. at Won, makes the main contact a customer if they aren't one yet
    The deal goes to the index given, or to the top of its new column. The
    caller holds lock_deals() and keeps the deal's history entry.
    """
    row = _row(conn, deal_id)
    if new_stage == row.stage:
        if index is not None:
            _place(conn, deal_id, new_stage, index)
        return Effects()

    now = clock.now()
    values: dict = {
        "stage": new_stage,
        "probability": USUAL_PROBABILITY[new_stage],
        "updated_at": now,
        "updated_by": by,
    }
    effects = Effects()
    if new_stage in CLOSED_STAGES:
        values["close_date"] = clock.today()
        effects.close_date_set = True
    conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
    conn.execute(
        insert(stage_changes).values(
            deal_id=deal_id, from_stage=row.stage, to_stage=new_stage, changed_at=now, changed_by=by
        )
    )
    if new_stage == "won" and row.main_contact_id is not None:
        effects.contact_now_customer = contacts_service.make_customer(conn, row.main_contact_id, by)
    _place(conn, deal_id, new_stage, index)
    return effects


def move_deal(conn: Connection, deal_id: int, data: MoveIn, by: str) -> MoveOut:
    lock_deals(conn)
    _row(conn, deal_id, lock=True)
    before = history.snapshot(conn, "deal", deal_id)
    effects = change_stage(conn, deal_id, data.stage, by, data.index)
    history.note(conn, "deal", deal_id, before, by)
    return MoveOut(deal=_get(conn, deal_id), effects=effects)


# ---------- Creating and editing ----------


def create_deal(conn: Connection, data: DealIn, by: str) -> DealOut:
    """A deal created at Won or Lost gets today's close date if it has none, and
    at Won its main contact becomes a customer. No stage change is recorded."""
    lock_deals(conn)
    _check_links(conn, data.model_dump())
    today = clock.today()
    now = clock.now()
    stage = data.stage
    probability = data.probability if data.probability is not None else USUAL_PROBABILITY[stage]
    close_date = data.close_date
    if stage in CLOSED_STAGES:
        probability = USUAL_PROBABILITY[stage]
        close_date = close_date or today
    deal_id = conn.execute(
        insert(deals)
        .values(
            name=data.name,
            organization_id=data.organization_id,
            main_contact_id=data.main_contact_id,
            stage=stage,
            value=data.value,
            probability=probability,
            close_date=close_date,
            position=-1,
            created_at=now,
            created_by=by,
            updated_at=now,
            updated_by=by,
        )
        .returning(deals.c.id)
    ).scalar_one()
    _place(conn, deal_id, stage, None)
    if stage == "won" and data.main_contact_id is not None:
        contacts_service.make_customer(conn, data.main_contact_id, by)
    return _get(conn, deal_id)


def update_deal(conn: Connection, deal_id: int, data: DealPatch, by: str) -> DealSaved:
    """A new stage goes through change_stage() first, then any probability and
    close date in the request are applied on top. Won and Lost keep 100% and 0%.
    The answer carries the stage change's effects, for the frontend's message.
    The whole save is one history entry, naming every field it changed."""
    lock_deals(conn)
    row = _row(conn, deal_id, lock=True)
    before = history.snapshot(conn, "deal", deal_id)
    sent = data.sent()
    _check_links(conn, sent)
    stage = sent.get("stage") or row.stage
    # A won or lost deal always has its actual close date, or it would drop out
    # of the board's Won and Lost columns and the dashboard's won figures.
    if stage in CLOSED_STAGES and "close_date" in sent and sent["close_date"] is None:
        raise Invalid({"close_date": CLOSED_NEEDS_DATE})
    now = clock.now()

    fields = history.differing(
        before, {k: v for k, v in sent.items() if k in ("name", "organization_id", "main_contact_id", "value")}
    )
    if fields:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**fields, updated_at=now, updated_by=by))

    effects = Effects()
    if stage != row.stage:
        effects = change_stage(conn, deal_id, stage, by)

    after = {k: v for k, v in sent.items() if k in ("probability", "close_date")}
    if stage in CLOSED_STAGES and "probability" in after:
        after["probability"] = USUAL_PROBABILITY[stage]
    after = history.differing(history.snapshot(conn, "deal", deal_id), after)
    if after:
        conn.execute(update(deals).where(deals.c.id == deal_id).values(**after, updated_at=now, updated_by=by))
    history.note(conn, "deal", deal_id, before, by)
    return DealSaved(**_get(conn, deal_id).model_dump(), effects=effects)


# ---------- Deleting ----------


def delete_preview(conn: Connection, deal_id: int) -> DealDeletePreview:
    _row(conn, deal_id)
    changes = conn.execute(
        select(func.count()).select_from(stage_changes).where(stage_changes.c.deal_id == deal_id)
    ).scalar_one()
    return DealDeletePreview(activities=activities_service.count_for_deal(conn, deal_id), stage_changes=changes)


def delete_deal(conn: Connection, deal_id: int) -> DealDeletePreview:
    """Deletes the deal's activities and stage changes with it."""
    preview = delete_preview(conn, deal_id)
    activities_service.delete_for_deal(conn, deal_id)
    conn.execute(sql_delete(stage_changes).where(stage_changes.c.deal_id == deal_id))
    history.forget(conn, "deal", [deal_id])
    conn.execute(sql_delete(deals).where(deals.c.id == deal_id))
    return preview


# ---------- The board ----------


def board(conn: Connection) -> Board:
    """Six columns in order, each with its cards in position order. Won and Lost
    hold this quarter's deals only. The summary counts open deals only."""
    today = clock.today()
    rows = conn.execute(deal_select().order_by(deals.c.position, deals.c.id)).all()
    columns = []
    for stage in STAGES:
        shown = [
            DealOut.from_row(row, today)
            for row in rows
            if row.stage == stage and shown_on_board(stage, row.close_date, today)
        ]
        columns.append(
            Column(
                stage=stage,
                count=len(shown),
                value=sum(d.value for d in shown),
                expected_revenue=total_expected_revenue([(d.value, d.probability) for d in shown]),
                deals=shown,
            )
        )
    open_deals = [d for column in columns if column.stage in OPEN_STAGES for d in column.deals]
    return Board(
        quarter_start=quarter_start(today),
        columns=columns,
        summary=BoardSummary(
            open_value=sum(d.value for d in open_deals),
            open_count=len(open_deals),
            expected_revenue=total_expected_revenue([(d.value, d.probability) for d in open_deals]),
            late=sum(1 for d in open_deals if d.days_late is not None),
        ),
    )
