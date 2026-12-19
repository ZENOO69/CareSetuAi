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
    household_name: str
    elder_name: str
    local_date: str
    time_zone: str
    viewer: Member
    role: Literal["caregiver", "older_adult"]
    items: list[Task]


class HouseholdSetupRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    household_name: str = Field(min_length=2, max_length=120)
    elder_name: str = Field(min_length=2, max_length=100)
    primary_caregiver_name: str | None = Field(default=None, min_length=2, max_length=100)
    secondary_caregiver_name: str | None = Field(default=None, min_length=2, max_length=100)
    elder_phone: str | None = Field(default=None, max_length=32)
    clear_sample_tasks: bool = False


class HouseholdSetupOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    household_id: str
    household_name: str
    elder_name: str
    primary_caregiver_name: str
    secondary_caregiver_name: str
    cleared_tasks: int
    firestore_synced: bool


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


class RegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=8, max_length=128)
    role: Literal["caregiver", "older_adult", "coordinator"] = "caregiver"
    organization_name: str = Field(default="Prajwalit & Roshan Home", min_length=2, max_length=120)
    elder_name: str | None = Field(default=None, max_length=100)
    phone_e164: str | None = Field(default=None, max_length=32)
    preferred_language: Literal["en", "hi", "mr"] = "en"
    fcm_device_token: str | None = Field(default=None, max_length=512)


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=6, max_length=128)


class AccountSummaryOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    email: str
    full_name: str
    role: Literal["caregiver", "older_adult", "coordinator"]
    organization_name: str
    household_id: str
    member_id: str | None
    phone_e164: str | None
    preferred_language: Literal["en", "hi", "mr"]
    hash_algorithm: str
    firestore_synced: bool
    created_at: str


class AuthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    access_token: str
    token_type: str = "bearer"
    account: AccountSummaryOut


class ProfileIntakeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(min_length=5, max_length=180)
    password: str | None = Field(default=None, min_length=8, max_length=128)
    role: Literal["caregiver", "older_adult", "coordinator"] = "caregiver"
    organization_name: str = Field(default="Prajwalit & Roshan Home", min_length=2, max_length=120)
    phone_e164: str | None = Field(default=None, max_length=32)
    emergency_contact_name: str | None = Field(default=None, max_length=120)
    emergency_contact_phone: str | None = Field(default=None, max_length=32)
    care_notes: str = Field(default="Standard daily coordination", max_length=1000)
    fcm_device_token: str | None = Field(default=None, max_length=512)


class ProfileRecordOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    full_name: str
    email: str
    role: str
    organization_name: str
    household_id: str
    phone_e164: str | None
    emergency_contact_name: str | None
    emergency_contact_phone: str | None
    care_notes: str
    has_credentials: bool
    hash_algorithm: str | None
    sha256_hash: str
    fcm_registered: bool
    firestore_synced: bool
    firestore_doc_path: str | None
    created_at: str


class ServiceCheck(BaseModel):
    model_config = ConfigDict(extra="forbid")
    connected: bool
    detail: str
    action_url: str | None = None


class FirebaseStatusOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    project_id: str | None
    admin_sdk: ServiceCheck
    firebase_auth: ServiceCheck
    firestore_db: ServiceCheck
    fcm_messaging: ServiceCheck
    sql_database: ServiceCheck


class FcmTestRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    device_token: str | None = Field(default=None, max_length=512)
    dry_run: bool = True


class FcmTestOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    success: bool
    message_id: str | None = None
    detail: str


class FirestoreSyncOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    synced: bool
    documents_written: int
    detail: str


class AssistantChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=1000)
    language: Literal["en", "hi", "mr"] = "en"
    via_voice: bool = False


class AssistantChatResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reply: str
    triage_level: Literal["routine", "caution", "urgent"]
    suggest_sos: bool
    referenced_tasks: list[str]
    suggested_prompts: list[str]
    disclaimer: str
    provider: Literal["gemini", "care-engine"]
