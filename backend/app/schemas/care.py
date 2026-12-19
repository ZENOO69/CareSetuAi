from typing import Literal
from pydantic import BaseModel, ConfigDict, Field


class Problem(BaseModel):
    model_config = ConfigDict(extra="forbid")
    detail: str


class Member(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    name: str


class Handover(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    recipient: Member
    requested_at: str


class Task(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    title: str
    kind: Literal["household", "routine", "appointment"]
    due_at: str
    owner: Member
    status: Literal["open", "done"]
    version: int = Field(ge=1)
    pending_handover: Handover | None
    completed_at: str | None


class DayPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")
    household_id: str
    local_date: str
    time_zone: str
    viewer: Member
    role: Literal["caregiver", "older_adult"]
    items: list[Task]


class Offer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: int = Field(ge=1)
    recipient_id: str


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: int = Field(ge=1)
    decision: Literal["accept", "decline"]


class Change(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: int = Field(ge=1)


class CreateTaskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=2, max_length=200)
    kind: Literal["household", "routine", "appointment"]
    due_at: str
    owner_id: str


class MemberDetail(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    name: str
    role: Literal["caregiver", "older_adult"]
    phone_e164: str | None
    active: bool


class InviteCaregiverRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=100)
    phone_e164: str | None = Field(default=None, max_length=32)


class WellnessCreateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    mood: Literal["calm", "happy", "tired", "anxious", "unwell"]
    note: str = Field(min_length=1, max_length=1000)


class WellnessEntryOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    author: Member
    mood: str
    note: str
    sha256_hash: str
    recorded_at: str


class RecordBookItemOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    seq: int
    event_type: str
    actor_name: str
    summary: str
    prev_hash: str
    entry_hash: str
    created_at: str


class RecordBookResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    household_id: str
    chain_valid: bool
    entries: list[RecordBookItemOut]


class SosTriggerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reason: str = Field(default="One-tap emergency SOS alert", min_length=2, max_length=240)
    notify_phone: str | None = Field(default=None, max_length=32)


class SosAlertOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    triggered_by: Member
    reason: str
    delivery_status: str
    recipients_summary: str
    sha256_hash: str
    created_at: str
