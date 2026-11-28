"""Types shared by every area's schemas."""

from datetime import date, datetime, timezone
from typing import Annotated

import re

from pydantic import AfterValidator, BaseModel, BeforeValidator, ConfigDict, Field, PlainSerializer


def _utc_text(moment: datetime) -> str:
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=timezone.utc)
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


# A time in UTC, written as ISO 8601 ending in Z.
UtcDateTime = Annotated[datetime, PlainSerializer(_utc_text, return_type=str)]


class Model(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Ref(Model):
    """A link to another record: {id, name}."""

    id: int
    name: str


class StageInfo(Model):
    key: str
    probability: int


class Meta(Model):
    today: date
    now: UtcDateTime
    quarter_start: date
    stages: list[StageInfo]


# ---------- Input helpers ----------

# The same pattern as the frontend: something@something.something
EMAIL_PATTERN = r"^[^\s@]+@[^\s@]+\.[^\s@]+$"


def _required(label: str):
    def check(value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError(f"{label} is required.")
        return value

    return check


def _optional(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


def _email(value: str | None) -> str | None:
    value = _optional(value)
    if value is not None and not re.match(EMAIL_PATTERN, value):
        raise ValueError("Enter an email address like name@example.com.")
    return value


def not_null(message: str):
    """Refuses an explicit null. A PATCH field left out keeps its value."""

    def check(value):
        if value is None:
            raise ValueError(message)
        return value

    return BeforeValidator(check)


def required_text(label: str):
    """Text that must not be empty once trimmed."""
    return Annotated[str, AfterValidator(_required(label))]


def patch_required_text(label: str):
    """For PATCH: may be left out, but not sent as null or empty."""
    return Annotated[str | None, not_null(f"{label} is required."), AfterValidator(_required(label))]


# Text that's trimmed, with an empty value stored as None.
OptionalText = Annotated[str | None, AfterValidator(_optional)]
Email = Annotated[str | None, AfterValidator(_email)]

# Whole numbers only: no strings, floats or booleans.
WholeNumber = Annotated[int, Field(strict=True)]


class Input(BaseModel):
    """Base for request bodies."""

    model_config = ConfigDict(str_strip_whitespace=False)

    def sent(self) -> dict:
        """Only the fields the request actually sent, for PATCH."""
        return {name: getattr(self, name) for name in self.model_fields_set}


class Counts(BaseModel):
    """What a delete would keep and remove."""

    contacts: int = 0
    deals: int = 0
    activities: int = 0
    stage_changes: int = 0
