from typing import Annotated

from app.core.people import Person
from app.core.schemas import Input, Model, OptionalText, UtcDateTime, not_null, required_text
from app.deals.schemas import DealOut


class OrganizationIn(Input):
    name: Annotated[str, required_text("Name")]
    website: OptionalText = None
    industry: OptionalText = None
    notes: OptionalText = None


class OrganizationPatch(Input):
    name: Annotated[str | None, not_null("Name is required."), required_text("Name")] = None
    website: OptionalText = None
    industry: OptionalText = None
    notes: OptionalText = None


class OrganizationOut(Model):
    id: int
    name: str
    website: str | None
    industry: str | None
    notes: str | None
    contact_count: int
    open_deal_count: int
    open_value: int
    created_at: UtcDateTime
    created_by: Person | None
    updated_at: UtcDateTime
    updated_by: Person | None


class OrganizationContact(Model):
    id: int
    name: str
    status: str
    job_title: str | None
    email: str | None


class OrganizationDetail(OrganizationOut):
    won_value: int
    contacts: list[OrganizationContact]
    deals: list[DealOut]


class OrganizationDeletePreview(Model):
    """Kept with no organization."""

    contacts: int
    deals: int
