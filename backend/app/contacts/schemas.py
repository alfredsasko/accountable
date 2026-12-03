from typing import Annotated, Literal

from app.core.people import Person, who
from app.core.schemas import (
    Email,
    Input,
    Model,
    OptionalText,
    Ref,
    UtcDateTime,
    not_null,
    required_text,
)
from app.deals.schemas import DealOut

Status = Literal["lead", "qualified", "customer"]


class ContactIn(Input):
    name: Annotated[str, required_text("Name")]
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    # New contacts start as Lead.
    status: Status = "lead"


class ContactPatch(Input):
    name: Annotated[str | None, not_null("Name is required."), required_text("Name")] = None
    email: Email = None
    phone: OptionalText = None
    job_title: OptionalText = None
    organization_id: int | None = None
    status: Annotated[Status | None, not_null("Status is required.")] = None


class ContactOut(Model):
    id: int
    name: str
    email: str | None
    phone: str | None
    job_title: str | None
    organization: Ref | None
    status: Status
    created_at: UtcDateTime
    created_by: Person | None
    updated_at: UtcDateTime
    updated_by: Person | None

    @classmethod
    def from_row(cls, row) -> "ContactOut":
        """Builds a contact from a row of the contacts service's select, with who_columns()."""
        return cls(
            id=row.id,
            name=row.name,
            email=row.email,
            phone=row.phone,
            job_title=row.job_title,
            organization=Ref(id=row.organization_id, name=row.organization_name) if row.organization_id else None,
            status=row.status,
            created_at=row.created_at,
            updated_at=row.updated_at,
            **who(row),
        )


class ContactDetail(ContactOut):
    deals: list[DealOut]


class ContactDeletePreview(Model):
    """Deals kept with no main contact, and the contact's own activities deleted."""

    deals: int
    activities: int
