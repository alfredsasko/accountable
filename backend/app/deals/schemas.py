from datetime import date
from typing import Annotated

from pydantic import Field, field_validator
from sqlalchemy import Select, select

from app.core.people import Person, who, who_columns
from app.core.schemas import Input, Model, Ref, UtcDateTime, not_null, required_text
from app.deals.stages import Stage, days_late, expected_revenue, set_by_hand
from app.tables import contacts, deals, organizations

# The most Postgres's integer column holds. A bigger value would fail there as a
# server error, though SQLite, with no such limit, would take it.
MAX_VALUE = 2_147_483_647
Value = Annotated[int, Field(strict=True, ge=0, le=MAX_VALUE)]
Probability = Annotated[int, Field(strict=True, ge=0, le=100)]
Index = Annotated[int, Field(strict=True, ge=0)]

CHOOSE_ORGANIZATION = "Choose an organization."


class DealIn(Input):
    name: Annotated[str, required_text("Name")]
    organization_id: int | None
    main_contact_id: int | None = None
    stage: Stage = "new"
    value: Value
    probability: Probability | None = None
    close_date: date | None = None

    @field_validator("organization_id")
    @classmethod
    def _organization_required(cls, value: int | None) -> int:
        if value is None:
            raise ValueError(CHOOSE_ORGANIZATION)
        return value


class DealPatch(Input):
    name: Annotated[str | None, not_null("Name is required."), required_text("Name")] = None
    organization_id: Annotated[int | None, not_null(CHOOSE_ORGANIZATION)] = None
    main_contact_id: int | None = None
    stage: Annotated[Stage | None, not_null("Stage is required.")] = None
    value: Annotated[Value | None, not_null("Value is required.")] = None
    probability: Annotated[Probability | None, not_null("Probability is required.")] = None
    close_date: date | None = None


class MoveIn(Input):
    stage: Stage
    index: Index


class DealOut(Model):
    id: int
    name: str
    organization: Ref | None
    main_contact: Ref | None
    stage: Stage
    value: int
    probability: int
    close_date: date | None
    position: int
    expected_revenue: int
    days_late: int | None
    set_by_hand: bool
    created_at: UtcDateTime
    created_by: Person | None
    updated_at: UtcDateTime
    updated_by: Person | None

    @classmethod
    def from_row(cls, row, today: date) -> "DealOut":
        """Builds a deal from a row of deal_select()."""
        return cls(
            id=row.id,
            name=row.name,
            organization=Ref(id=row.organization_id, name=row.organization_name) if row.organization_id else None,
            main_contact=Ref(id=row.main_contact_id, name=row.main_contact_name) if row.main_contact_id else None,
            stage=row.stage,
            value=row.value,
            probability=row.probability,
            close_date=row.close_date,
            position=row.position,
            expected_revenue=expected_revenue(row.value, row.probability),
            days_late=days_late(row.stage, row.close_date, today),
            set_by_hand=set_by_hand(row.stage, row.probability),
            created_at=row.created_at,
            updated_at=row.updated_at,
            **who(row),
        )


def deal_select() -> Select:
    """Deals with their organization's and main contact's names, and who added and
    last changed them, for DealOut.from_row()."""
    return select(
        deals,
        organizations.c.name.label("organization_name"),
        contacts.c.name.label("main_contact_name"),
        *who_columns(deals),
    ).select_from(
        deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
            contacts, deals.c.main_contact_id == contacts.c.id
        )
    )


class Effects(Model):
    """What a stage change did besides the stage, for the frontend's message."""

    close_date_set: bool = False
    contact_now_customer: Ref | None = None


class DealSaved(DealOut):
    """A deal after an edit, with what its stage change did, if there was one."""

    effects: Effects


class MoveOut(Model):
    deal: DealOut
    effects: Effects


class DealDeletePreview(Model):
    """Deleted with the deal."""

    activities: int
    stage_changes: int


class Column(Model):
    stage: Stage
    count: int
    value: int
    expected_revenue: int
    deals: list[DealOut]


class BoardSummary(Model):
    open_value: int
    open_count: int
    expected_revenue: int
    late: int


class Board(Model):
    quarter_start: date
    columns: list[Column]
    summary: BoardSummary
