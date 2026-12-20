from alembic import op
import sqlalchemy as sa

revision = "0005_task_sync_fields"
down_revision = "0004_gps_medical_escalation"
branch_labels = None
depends_on = None


def _add_missing_columns(table_name: str, columns: list[sa.Column]) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        return
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    for col in columns:
        if col.name not in existing:
            op.add_column(table_name, col)


def _drop_existing_columns(table_name: str, column_names: list[str]) -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if not inspector.has_table(table_name):
        return
    existing = {col["name"] for col in inspector.get_columns(table_name)}
    for col_name in column_names:
        if col_name in existing:
            op.drop_column(table_name, col_name)


def upgrade() -> None:
    _add_missing_columns(
        "household_members",
        [
            sa.Column("email", sa.String(180), nullable=True),
        ],
    )
    _add_missing_columns(
        "tasks",
        [
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("priority", sa.String(16), nullable=False, server_default="medium"),
            sa.Column("created_by_id", sa.String(64), nullable=True),
            sa.Column("consumer_id", sa.String(64), nullable=True),
            sa.Column("created_at", sa.String(40), nullable=False, server_default=""),
            sa.Column("updated_at", sa.String(40), nullable=False, server_default=""),
        ],
    )


def downgrade() -> None:
    _drop_existing_columns(
        "tasks",
        [
            "updated_at",
            "created_at",
            "consumer_id",
            "created_by_id",
            "priority",
            "description",
        ],
    )
    _drop_existing_columns("household_members", ["email"])
