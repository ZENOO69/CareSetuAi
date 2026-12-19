from alembic import op
import sqlalchemy as sa

revision = "0004_gps_medical_escalation"
down_revision = "0003_emergency_and_access"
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
        "care_profiles",
        [
            sa.Column("age", sa.Integer(), nullable=True),
            sa.Column("blood_group", sa.String(16), nullable=True),
            sa.Column("allergies", sa.String(300), nullable=True),
            sa.Column("medical_conditions", sa.String(400), nullable=True),
            sa.Column("share_medical_in_sos", sa.Boolean(), nullable=False, server_default=sa.false()),
        ],
    )
    _add_missing_columns(
        "emergency_alerts",
        [
            sa.Column("severity", sa.String(24), nullable=False, server_default="critical"),
            sa.Column("accuracy", sa.Float(), nullable=True),
            sa.Column("speed", sa.Float(), nullable=True),
            sa.Column("heading", sa.Float(), nullable=True),
            sa.Column("address", sa.String(300), nullable=True),
            sa.Column("location_status", sa.String(32), nullable=False, server_default="FETCHING"),
            sa.Column("location_timestamp", sa.String(40), nullable=True),
            sa.Column("location_sharing_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("assigned_caregivers", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("notification_status", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("responding_by_id", sa.String(64), nullable=True),
            sa.Column("responding_by_name", sa.String(100), nullable=True),
            sa.Column("responding_at", sa.String(40), nullable=True),
            sa.Column("cancelled_by_name", sa.String(100), nullable=True),
            sa.Column("cancelled_at", sa.String(40), nullable=True),
            sa.Column("tracking_token", sa.String(128), nullable=True),
            sa.Column("expires_at", sa.String(40), nullable=True),
            sa.Column("updated_at", sa.String(40), nullable=False, server_default=""),
        ],
    )


def downgrade() -> None:
    _drop_existing_columns(
        "emergency_alerts",
        [
            "updated_at",
            "expires_at",
            "tracking_token",
            "cancelled_at",
            "cancelled_by_name",
            "responding_at",
            "responding_by_name",
            "responding_by_id",
            "notification_status",
            "assigned_caregivers",
            "location_sharing_active",
            "location_timestamp",
            "location_status",
            "address",
            "heading",
            "speed",
            "accuracy",
            "severity",
        ],
    )
    _drop_existing_columns(
        "care_profiles",
        [
            "share_medical_in_sos",
            "medical_conditions",
            "allergies",
            "blood_group",
            "age",
        ],
    )
