from sqlalchemy import Boolean, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.session import Base

class Household(Base):
    __tablename__ = "households"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    time_zone: Mapped[str] = mapped_column(String(64), nullable=False, default="Asia/Kolkata")
    address_label: Mapped[str | None] = mapped_column(String(200), nullable=True)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    caretaker_passcode_hash: Mapped[str | None] = mapped_column(String(128), nullable=True)
    caretaker_passcode_salt: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

class UserAccount(Base):
    __tablename__ = "user_accounts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    email: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    password_salt: Mapped[str] = mapped_column(String(64), nullable=False)
    hash_algorithm: Mapped[str] = mapped_column(String(32), nullable=False, default="pbkdf2_hmac_sha256")
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="caregiver")
    organization_name: Mapped[str] = mapped_column(String(120), nullable=False, default="Prajwalit & Roshan Home")
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    member_id: Mapped[str | None] = mapped_column(ForeignKey("household_members.id"), nullable=True)
    phone_e164: Mapped[str | None] = mapped_column(String(32), nullable=True)
    preferred_language: Mapped[str] = mapped_column(String(8), nullable=False, default="en")
    fcm_device_token: Mapped[str | None] = mapped_column(String(512), nullable=True)
    firebase_uid: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    firestore_synced: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

class CareProfile(Base):
    __tablename__ = "care_profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[str | None] = mapped_column(ForeignKey("user_accounts.id"), nullable=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(180), index=True, nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    organization_name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone_e164: Mapped[str | None] = mapped_column(String(32), nullable=True)
    emergency_contact_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    encrypted_care_notes: Mapped[str] = mapped_column(Text, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    fcm_device_token: Mapped[str | None] = mapped_column(String(512), nullable=True)
    firestore_synced: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    firestore_doc_path: Mapped[str | None] = mapped_column(String(200), nullable=True)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    blood_group: Mapped[str | None] = mapped_column(String(16), nullable=True)
    allergies: Mapped[str | None] = mapped_column(String(300), nullable=True)
    medical_conditions: Mapped[str | None] = mapped_column(String(400), nullable=True)
    share_medical_in_sos: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

class HouseholdMember(Base):
    __tablename__ = "household_members"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    firebase_uid: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str | None] = mapped_column(String(180), nullable=True, index=True)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    phone_e164: Mapped[str | None] = mapped_column(String(32), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

class TaskRecord(Base):
    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)
    priority: Mapped[str] = mapped_column(String(16), nullable=False, default="medium")
    due_at: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("household_members.id"), nullable=False)
    created_by_id: Mapped[str | None] = mapped_column(ForeignKey("household_members.id"), nullable=True)
    consumer_id: Mapped[str | None] = mapped_column(ForeignKey("household_members.id"), nullable=True, index=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="open")
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    updated_at: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    completed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)

    owner: Mapped[HouseholdMember] = relationship("HouseholdMember", foreign_keys=[owner_id])
    created_by: Mapped[HouseholdMember | None] = relationship("HouseholdMember", foreign_keys=[created_by_id])
    consumer: Mapped[HouseholdMember | None] = relationship("HouseholdMember", foreign_keys=[consumer_id])

class HandoverRecord(Base):
    __tablename__ = "handovers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True, nullable=False)
    requester_id: Mapped[str] = mapped_column(ForeignKey("household_members.id"), nullable=False)
    recipient_id: Mapped[str] = mapped_column(ForeignKey("household_members.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    requested_at: Mapped[str] = mapped_column(String(40), nullable=False)
    resolved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)

    recipient: Mapped[HouseholdMember] = relationship("HouseholdMember", foreign_keys=[recipient_id])

class WellnessEntry(Base):
    __tablename__ = "wellness_entries"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    author_id: Mapped[str] = mapped_column(ForeignKey("household_members.id"), nullable=False)
    mood: Mapped[str] = mapped_column(String(32), nullable=False)
    encrypted_note: Mapped[str] = mapped_column(Text, nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    recorded_at: Mapped[str] = mapped_column(String(40), nullable=False)

    author: Mapped[HouseholdMember] = relationship("HouseholdMember", foreign_keys=[author_id])

class RecordBookEntry(Base):
    __tablename__ = "record_book_entries"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    seq: Mapped[int] = mapped_column(Integer, nullable=False)
    event_type: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(64), nullable=False)
    actor_name: Mapped[str] = mapped_column(String(100), nullable=False)
    encrypted_payload: Mapped[str] = mapped_column(Text, nullable=False)
    prev_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    entry_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

class SosAlert(Base):
    __tablename__ = "sos_alerts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    triggered_by_id: Mapped[str] = mapped_column(ForeignKey("household_members.id"), nullable=False)
    reason: Mapped[str] = mapped_column(String(240), nullable=False)
    delivery_status: Mapped[str] = mapped_column(String(64), nullable=False)
    recipients_summary: Mapped[str] = mapped_column(String(240), nullable=False)
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

class DevicePushToken(Base):
    __tablename__ = "device_push_tokens"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    member_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="caregiver")
    token: Mapped[str] = mapped_column(String(512), unique=True, nullable=False)
    platform: Mapped[str] = mapped_column(String(32), nullable=False, default="web")
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)
    updated_at: Mapped[str] = mapped_column(String(40), nullable=False)

class EmergencyAlert(Base):
    __tablename__ = "emergency_alerts"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    elderly_person_id: Mapped[str] = mapped_column(String(64), nullable=False)
    elderly_person_name: Mapped[str] = mapped_column(String(100), nullable=False)
    elderly_photo_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    triggered_by_id: Mapped[str] = mapped_column(String(64), nullable=False)
    triggered_by_name: Mapped[str] = mapped_column(String(100), nullable=False)
    emergency_type: Mapped[str] = mapped_column(String(40), nullable=False)
    severity: Mapped[str] = mapped_column(String(24), nullable=False, default="critical")
    is_simulation: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    reason: Mapped[str] = mapped_column(String(300), nullable=False)
    location_label: Mapped[str] = mapped_column(String(200), nullable=False)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    speed: Mapped[float | None] = mapped_column(Float, nullable=True)
    heading: Mapped[float | None] = mapped_column(Float, nullable=True)
    address: Mapped[str | None] = mapped_column(String(300), nullable=True)
    location_status: Mapped[str] = mapped_column(String(32), nullable=False, default="FETCHING")
    location_timestamp: Mapped[str | None] = mapped_column(String(40), nullable=True)
    location_sharing_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    maps_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    emergency_contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE", index=True)
    assigned_caregivers: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    notification_status: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    escalation_stage: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    escalation_log: Mapped[str] = mapped_column(Text, nullable=False, default="[]")
    silenced_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    acknowledged_by_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    acknowledged_by_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    acknowledged_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    response_time_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    responding_by_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    responding_by_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    responding_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    resolved_by_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    resolved_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    resolution_time_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    cancelled_by_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    cancelled_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    tracking_token: Mapped[str | None] = mapped_column(String(128), nullable=True)
    expires_at: Mapped[str | None] = mapped_column(String(40), nullable=True)
    updated_at: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    sha256_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)

