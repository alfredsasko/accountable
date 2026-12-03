"""The history: who moved a deal from one stage to the next, and every save that
changed an organization, contact or deal.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-03
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _batch_stage_changes():
    # SQLite can't add a column with a link to another table in place, so the table
    # is rebuilt, keeping its ids counting up. Postgres alters it in place, which
    # keeps its row level security.
    sqlite = op.get_bind().dialect.name == "sqlite"
    return op.batch_alter_table(
        "stage_changes", recreate="always" if sqlite else "auto", table_kwargs={"sqlite_autoincrement": True}
    )


def upgrade() -> None:
    with _batch_stage_changes() as batch:
        batch.add_column(
            sa.Column(
                "changed_by",
                sa.String(),
                sa.ForeignKey("users.id", name="stage_changes_changed_by_fkey"),
                nullable=True,
            )
        )
        batch.create_index("ix_stage_changes_changed_by", ["changed_by"])

    op.create_table(
        "changes",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("record_type", sa.String(), nullable=False),
        sa.Column("record_id", sa.Integer(), nullable=False),
        sa.Column("changed_at", sa.DateTime(), nullable=False),
        sa.Column("changed_by", sa.String(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("fields", sa.String(), nullable=False),
        sa.CheckConstraint("record_type IN ('organization', 'contact', 'deal')", name="change_record_type_valid"),
        sqlite_autoincrement=True,
    )
    op.create_index("ix_changes_record", "changes", ["record_type", "record_id"])
    op.create_index("ix_changes_changed_by", "changes", ["changed_by"])

    if op.get_bind().dialect.name == "postgresql":
        # As in 0001: shuts Supabase's Data API out of the new table.
        op.execute("ALTER TABLE changes ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    op.drop_table("changes")
    with _batch_stage_changes() as batch:
        batch.drop_index("ix_stage_changes_changed_by")
        batch.drop_column("changed_by")
