from sqlalchemy import Boolean, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.session import Base


class Household(Base):
    __tablename__ = "households"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    time_zone: Mapped[str] = mapped_column(String(64), nullable=False, default="Asia/Kolkata")
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)


class HouseholdMember(Base):
    __tablename__ = "household_members"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    firebase_uid: Mapped[str | None] = mapped_column(String(128), unique=True, nullable=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)  # caregiver | older_adult
    phone_e164: Mapped[str | None] = mapped_column(String(32), nullable=True)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[str] = mapped_column(String(40), nullable=False)


class TaskRecord(Base):
    __tablename__ = "tasks"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    household_id: Mapped[str] = mapped_column(ForeignKey("households.id"), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    kind: Mapped[str] = mapped_column(String(32), nullable=False)  # household | routine | appointment
    due_at: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("household_members.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="open")  # open | done
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    completed_at: Mapped[str | None] = mapped_column(String(40), nullable=True)

    owner: Mapped[HouseholdMember] = relationship("HouseholdMember", foreign_keys=[owner_id])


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
