from pydantic import Field

from app.core.schemas import Model, Ref
from app.deals.stages import Stage


class OrganizationResult(Model):
    id: int
    name: str
    industry: str | None


class ContactResult(Model):
    id: int
    name: str
    organization: Ref | None


class DealResult(Model):
    id: int
    name: str
    organization: Ref | None
    stage: Stage


class SearchResults(Model):
    organizations: list[OrganizationResult] = Field(default_factory=list)
    contacts: list[ContactResult] = Field(default_factory=list)
    deals: list[DealResult] = Field(default_factory=list)
