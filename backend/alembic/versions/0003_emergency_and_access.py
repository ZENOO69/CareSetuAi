"""Add caretaker access passcode, GPS location, push tokens, and emergency_alerts table.

Revision ID: 0003_emergency_and_access
Revises: 0002_user_accounts_and_profiles
Create Date: 2026-12-19
"""
from alembic import op
import sqlalchemy as sa

revision = "0003_emergency_and_access"
down_revision = "0002_user_accounts_and_profiles"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("households", sa.Column("address_label", sa.String(200), nullable=True))
    op.add_column("households", sa.Column("latitude", sa.Float(), nullable=True))
    op.add_column("households", sa.Column("longitude", sa.Float(), nullable=True))
    op.add_column("households", sa.Column("caretaker_passcode_hash", sa.String(128), nullable=True))
    op.add_column("households", sa.Column("caretaker_passcode_salt", sa.String(64), nullable=True))

    op.create_table(
        "device_push_tokens",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("household_id", sa.String(64), sa.ForeignKey("households.id"), nullable=False),
        sa.Column("member_id", sa.String(64), nullable=True),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("token", sa.String(512), unique=True, nullable=False),
        sa.Column("platform", sa.String(32), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("updated_at", sa.String(40), nullable=False),
    )

    op.create_table(
        "emergency_alerts",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("household_id", sa.String(64), sa.ForeignKey("households.id"), nullable=False),
        sa.Column("elderly_person_id", sa.String(64), nullable=False),
        sa.Column("elderly_person_name", sa.String(100), nullable=False),
        sa.Column("elderly_photo_url", sa.String(300), nullable=True),
        sa.Column("triggered_by_id", sa.String(64), nullable=False),
        sa.Column("triggered_by_name", sa.String(100), nullable=False),
        sa.Column("emergency_type", sa.String(40), nullable=False),
        sa.Column("is_simulation", sa.Boolean(), nullable=False),
        sa.Column("reason", sa.String(300), nullable=False),
        sa.Column("location_label", sa.String(200), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=True),
        sa.Column("longitude", sa.Float(), nullable=True),
        sa.Column("maps_url", sa.String(300), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(32), nullable=True),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("escalation_stage", sa.Integer(), nullable=False),
        sa.Column("escalation_log", sa.Text(), nullable=False),
        sa.Column("silenced_at", sa.String(40), nullable=True),
        sa.Column("acknowledged_by_id", sa.String(64), nullable=True),
        sa.Column("acknowledged_by_name", sa.String(100), nullable=True),
        sa.Column("acknowledged_at", sa.String(40), nullable=True),
        sa.Column("response_time_seconds", sa.Integer(), nullable=True),
        sa.Column("resolved_by_name", sa.String(100), nullable=True),
        sa.Column("resolved_at", sa.String(40), nullable=True),
        sa.Column("resolution_time_seconds", sa.Integer(), nullable=True),
        sa.Column("sha256_hash", sa.String(64), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("emergency_alerts")
    op.drop_table("device_push_tokens")
    op.drop_column("households", "caretaker_passcode_salt")
    op.drop_column("households", "caretaker_passcode_hash")
    op.drop_column("households", "longitude")
    op.drop_column("households", "latitude")
    op.drop_column("households", "address_label")
