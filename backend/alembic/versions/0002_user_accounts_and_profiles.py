"""Add user_accounts and care_profiles tables.

Revision ID: 0002_user_accounts_and_profiles
Revises: 0001_initial_schema
Create Date: 2026-12-19
"""
from alembic import op
import sqlalchemy as sa

revision = "0002_user_accounts_and_profiles"
down_revision = "0001_initial_schema"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "user_accounts",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("email", sa.String(180), unique=True, nullable=False),
        sa.Column("password_hash", sa.String(128), nullable=False),
        sa.Column("password_salt", sa.String(64), nullable=False),
        sa.Column("hash_algorithm", sa.String(32), nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("organization_name", sa.String(120), nullable=False),
        sa.Column("household_id", sa.String(64), sa.ForeignKey("households.id"), nullable=False),
        sa.Column("member_id", sa.String(64), sa.ForeignKey("household_members.id"), nullable=True),
        sa.Column("phone_e164", sa.String(32), nullable=True),
        sa.Column("preferred_language", sa.String(8), nullable=False),
        sa.Column("fcm_device_token", sa.String(512), nullable=True),
        sa.Column("firebase_uid", sa.String(128), unique=True, nullable=True),
        sa.Column("firestore_synced", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
    )
    op.create_table(
        "care_profiles",
        sa.Column("id", sa.String(64), primary_key=True),
        sa.Column("account_id", sa.String(64), sa.ForeignKey("user_accounts.id"), nullable=True),
        sa.Column("household_id", sa.String(64), sa.ForeignKey("households.id"), nullable=False),
        sa.Column("full_name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(180), nullable=False),
        sa.Column("role", sa.String(32), nullable=False),
        sa.Column("organization_name", sa.String(120), nullable=False),
        sa.Column("phone_e164", sa.String(32), nullable=True),
        sa.Column("emergency_contact_name", sa.String(120), nullable=True),
        sa.Column("emergency_contact_phone", sa.String(32), nullable=True),
        sa.Column("encrypted_care_notes", sa.Text(), nullable=False),
        sa.Column("sha256_hash", sa.String(64), nullable=False),
        sa.Column("fcm_device_token", sa.String(512), nullable=True),
        sa.Column("firestore_synced", sa.Boolean(), nullable=False),
        sa.Column("firestore_doc_path", sa.String(200), nullable=True),
        sa.Column("created_at", sa.String(40), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("care_profiles")
    op.drop_table("user_accounts")
