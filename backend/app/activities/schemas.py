from datetime import UTC, date, datetime
from typing import Annotated, Literal

from pydantic import AfterValidator

from app.core.people import Person
from app.core.schemas import Input, Model, Ref, UtcDateTime, not_null, required_text

ActivityType = Literal["note", "call", "email"]


def _aware(moment: datetime | None) -> datetime | None:
    # A time sent with no timezone is taken as UTC.
    if moment is not None and moment.tzinfo is None:
        moment = moment.replace(tzinfo=UTC)
    return moment


When = Annotated[datetime, AfterValidator(_aware)]


class ActivityIn(Input):
    type: ActivityType = "note"
    description: Annotated[str, required_text("Description")]
    occurred_at: When | None = None  # now if left out
    follow_up_date: date | None = None
    follow_up_done: bool = False
    contact_id: int | None = None
    deal_id: int | None = None


class ActivityPatch(Input):
    type: Annotated[ActivityType | None, not_null("Type is required.")] = None
    description: Annotated[str | None, not_null("Description is required."), required_text("Description")] = None
    occurred_at: Annotated[When | None, not_null("When is required.")] = None
    follow_up_date: date | None = None
    follow_up_done: Annotated[bool | None, not_null("Done must be yes or no.")] = None


class ActivityOut(Model):
    id: int
    type: ActivityType
    description: str
    occurred_at: UtcDateTime
    follow_up_date: date | None
    follow_up_done: bool
    contact: Ref | None
    deal: Ref | None
    created_at: UtcDateTime
    created_by: Person | None
    updated_at: UtcDateTime
    updated_by: Person | None


class TimelineEntry(Model):
    """An activity or a stage change, as timelines and recent activity show them."""

    kind: Literal["activity", "stage_change"]
    id: int
    at: UtcDateTime
    # Activities
    type: ActivityType | None = None
    description: str | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None
    # Who added the activity, or who made the stage change
    created_by: Person | None = None
    updated_by: Person | None = None
    # Stage changes
    from_stage: str | None = None
    to_stage: str | None = None
    # What it relates to
    deal: Ref | None = None
    contact: Ref | None = None
