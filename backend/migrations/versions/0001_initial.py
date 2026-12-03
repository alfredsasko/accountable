"""The whole schema, from nothing: users, and the five record tables with who added
and last changed each record.

Revision ID: 0001
Revises:
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

STAGES = "('new', 'qualified', 'proposal', 'negotiation', 'won', 'lost')"
TABLES = ["users", "organizations", "contacts", "deals", "activities", "stage_changes"]


def _who() -> list:
    """created_at, created_by, updated_at and updated_by, with their links to users."""
    return [
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.Column("created_by", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
        sa.Column("updated_by", sa.String(), sa.ForeignKey("users.id"), nullable=True),
    ]


def _indexes(table: str, *columns: str) -> None:
    for column in columns:
        op.create_index(f"ix_{table}_{column}", table, [column])


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("email", sa.String(), nullable=False),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("updated_at", sa.DateTime(), nullable=False),
    )
    op.create_table(
        "organizations",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("website", sa.String(), nullable=True),
        sa.Column("industry", sa.String(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        *_who(),
        sa.CheckConstraint("length(trim(name)) > 0", name="organization_name_required"),
        sqlite_autoincrement=True,
    )
    _indexes("organizations", "created_by", "updated_by")

    op.create_table(
        "contacts",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("email", sa.String(), nullable=True),
        sa.Column("phone", sa.String(), nullable=True),
        sa.Column("job_title", sa.String(), nullable=True),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id", ondelete="SET NULL")),
        sa.Column("status", sa.String(), nullable=False),
        *_who(),
        sa.CheckConstraint("length(trim(name)) > 0", name="contact_name_required"),
        sa.CheckConstraint("status IN ('lead', 'qualified', 'customer')", name="contact_status_valid"),
        sqlite_autoincrement=True,
    )
    _indexes("contacts", "organization_id", "created_by", "updated_by")

    op.create_table(
        "deals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(), nullable=False),
        sa.Column("organization_id", sa.Integer(), sa.ForeignKey("organizations.id", ondelete="SET NULL")),
        sa.Column("main_contact_id", sa.Integer(), sa.ForeignKey("contacts.id", ondelete="SET NULL")),
        sa.Column("stage", sa.String(), nullable=False),
        sa.Column("value", sa.Integer(), nullable=False),
        sa.Column("probability", sa.Integer(), nullable=False),
        sa.Column("close_date", sa.Date(), nullable=True),
        sa.Column("position", sa.Integer(), nullable=False),
        *_who(),
        sa.CheckConstraint("length(trim(name)) > 0", name="deal_name_required"),
        sa.CheckConstraint(f"stage IN {STAGES}", name="deal_stage_valid"),
        sa.CheckConstraint("value >= 0", name="deal_value_not_negative"),
        sa.CheckConstraint("probability BETWEEN 0 AND 100", name="deal_probability_range"),
        sqlite_autoincrement=True,
    )
    _indexes("deals", "organization_id", "main_contact_id", "created_by", "updated_by")
    op.create_index("ix_deals_stage_position", "deals", ["stage", "position"])

    op.create_table(
        "activities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("type", sa.String(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("occurred_at", sa.DateTime(), nullable=False),
        sa.Column("follow_up_date", sa.Date(), nullable=True),
        sa.Column("follow_up_done", sa.Boolean(), nullable=False),
        sa.Column("contact_id", sa.Integer(), sa.ForeignKey("contacts.id", ondelete="CASCADE")),
        sa.Column("deal_id", sa.Integer(), sa.ForeignKey("deals.id", ondelete="CASCADE")),
        *_who(),
        sa.CheckConstraint("type IN ('note', 'call', 'email')", name="activity_type_valid"),
        sa.CheckConstraint("length(trim(description)) > 0", name="activity_description_required"),
        sa.CheckConstraint("(contact_id IS NULL) <> (deal_id IS NULL)", name="activity_one_subject"),
        sa.CheckConstraint("follow_up_done = false OR follow_up_date IS NOT NULL", name="activity_done_needs_date"),
        sqlite_autoincrement=True,
    )
    _indexes("activities", "contact_id", "deal_id", "follow_up_date", "created_by", "updated_by")

    op.create_table(
        "stage_changes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("deal_id", sa.Integer(), sa.ForeignKey("deals.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_stage", sa.String(), nullable=False),
        sa.Column("to_stage", sa.String(), nullable=False),
        sa.Column("changed_at", sa.DateTime(), nullable=False),
        sa.CheckConstraint(f"from_stage IN {STAGES}", name="stage_change_from_valid"),
        sa.CheckConstraint(f"to_stage IN {STAGES}", name="stage_change_to_valid"),
        sqlite_autoincrement=True,
    )
    _indexes("stage_changes", "deal_id")

    if op.get_bind().dialect.name == "postgresql":
        # Supabase serves every table in the public schema through its Data API,
        # to anyone with the publishable key, which the browser holds. Row level
        # security with no policies shuts that door. The backend connects as the
        # tables' owner, which it doesn't apply to.
        for table in [*TABLES, "alembic_version"]:
            op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
