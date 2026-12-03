"""The seven tables, in SQLAlchemy Core. The whole data model is in one place.

The migrations in backend/migrations build this schema. A change here needs a
new migration (`uv run alembic revision --autogenerate`)."""

from datetime import UTC, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    TypeDecorator,
)

metadata = MetaData()


class UtcDateTime(TypeDecorator):
    """A time stored as naive UTC and read back as timezone-aware UTC."""

    impl = DateTime
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Times must carry a timezone before they're stored")
        return value.astimezone(UTC).replace(tzinfo=None)

    def process_result_value(self, value: datetime | None, dialect):
        return value.replace(tzinfo=UTC) if value is not None else None


def _in(column: str, values: list[str]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


STAGE_VALUES = ["new", "qualified", "proposal", "negotiation", "won", "lost"]
STATUS_VALUES = ["lead", "qualified", "customer"]
TYPE_VALUES = ["note", "call", "email"]
RECORD_TYPES = ["organization", "contact", "deal"]


def _timestamps() -> list[Column]:
    """When the record was added and last changed, and by whom. Empty only in data
    from before people were recorded."""
    return [
        Column("created_at", UtcDateTime, nullable=False),
        Column("created_by", String, ForeignKey("users.id"), index=True),
        Column("updated_at", UtcDateTime, nullable=False),
        Column("updated_by", String, ForeignKey("users.id"), index=True),
    ]


# The people who have signed in, so records can show their names. Supabase holds
# the people themselves, and the backend can't list them. Never deleted.
users = Table(
    "users",
    metadata,
    Column("id", String, primary_key=True),  # Supabase's user id
    Column("email", String, nullable=False),
    Column("name", String, nullable=False),  # empty when there's no display name
    Column("updated_at", UtcDateTime, nullable=False),
)


organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("website", String),
    Column("industry", String),
    Column("notes", Text),
    *_timestamps(),
    CheckConstraint("length(trim(name)) > 0", name="organization_name_required"),
    sqlite_autoincrement=True,
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("email", String),
    Column("phone", String),
    Column("job_title", String),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("status", String, nullable=False),
    *_timestamps(),
    CheckConstraint("length(trim(name)) > 0", name="contact_name_required"),
    CheckConstraint(_in("status", STATUS_VALUES), name="contact_status_valid"),
    sqlite_autoincrement=True,
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
    Column("organization_id", Integer, ForeignKey("organizations.id", ondelete="SET NULL"), index=True),
    Column("main_contact_id", Integer, ForeignKey("contacts.id", ondelete="SET NULL"), index=True),
    Column("stage", String, nullable=False),
    Column("value", Integer, nullable=False),
    Column("probability", Integer, nullable=False),
    Column("close_date", Date),
    Column("position", Integer, nullable=False),
    *_timestamps(),
    CheckConstraint("length(trim(name)) > 0", name="deal_name_required"),
    CheckConstraint(_in("stage", STAGE_VALUES), name="deal_stage_valid"),
    CheckConstraint("value >= 0", name="deal_value_not_negative"),
    CheckConstraint("probability BETWEEN 0 AND 100", name="deal_probability_range"),
    Index("ix_deals_stage_position", "stage", "position"),
    sqlite_autoincrement=True,
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("type", String, nullable=False),
    Column("description", Text, nullable=False),
    Column("occurred_at", UtcDateTime, nullable=False),
    Column("follow_up_date", Date, index=True),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    Column("contact_id", Integer, ForeignKey("contacts.id", ondelete="CASCADE"), index=True),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE"), index=True),
    *_timestamps(),
    CheckConstraint(_in("type", TYPE_VALUES), name="activity_type_valid"),
    CheckConstraint("length(trim(description)) > 0", name="activity_description_required"),
    CheckConstraint("(contact_id IS NULL) <> (deal_id IS NULL)", name="activity_one_subject"),
    CheckConstraint("follow_up_done = false OR follow_up_date IS NOT NULL", name="activity_done_needs_date"),
    sqlite_autoincrement=True,
)

stage_changes = Table(
    "stage_changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("deal_id", Integer, ForeignKey("deals.id", ondelete="CASCADE"), nullable=False, index=True),
    Column("from_stage", String, nullable=False),
    Column("to_stage", String, nullable=False),
    Column("changed_at", UtcDateTime, nullable=False),
    Column("changed_by", String, ForeignKey("users.id"), index=True),
    CheckConstraint(_in("from_stage", STAGE_VALUES), name="stage_change_from_valid"),
    CheckConstraint(_in("to_stage", STAGE_VALUES), name="stage_change_to_valid"),
    sqlite_autoincrement=True,
)

# Every save that changed an organization, contact or deal: when, by whom, and
# which of the fields it shows. Being added isn't kept here: the record holds it.
changes = Table(
    "changes",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("record_type", String, nullable=False),
    Column("record_id", Integer, nullable=False),
    Column("changed_at", UtcDateTime, nullable=False),
    Column("changed_by", String, ForeignKey("users.id"), index=True),
    Column("fields", String, nullable=False),  # field names, comma-separated, in the form's order
    CheckConstraint(_in("record_type", RECORD_TYPES), name="change_record_type_valid"),
    Index("ix_changes_record", "record_type", "record_id"),
    sqlite_autoincrement=True,
)

TABLE_NAMES = [t.name for t in metadata.sorted_tables]
