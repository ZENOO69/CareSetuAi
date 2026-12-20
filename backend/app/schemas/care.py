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
    description: str | None = None
    kind: Literal["household", "routine", "appointment"]
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    due_at: str
    owner: Member
    created_by: Member | None = None
    consumer: Member | None = None
    status: Literal["open", "done"]
    version: int = Field(ge=1)
    pending_handover: Handover | None
    created_at: str | None = None
    updated_at: str | None = None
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
    address_label: str | None = Field(default=None, max_length=240)
    latitude: float | None = None
    longitude: float | None = None
    caretaker_passcode: str | None = Field(default=None, min_length=4, max_length=64)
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
    description: str | None = Field(default=None, max_length=1000)
    kind: Literal["household", "routine", "appointment"]
    priority: Literal["low", "medium", "high", "urgent"] = "medium"
    due_at: str
    owner_id: str
    consumer_id: str | None = None

class UpdateTaskRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_version: int = Field(ge=1)
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    kind: Literal["household", "routine", "appointment"] | None = None
    priority: Literal["low", "medium", "high", "urgent"] | None = None
    due_at: str | None = None
    owner_id: str | None = None
    consumer_id: str | None = None
    status: Literal["open", "done"] | None = None

class DeleteTaskOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    deleted: bool
    id: str
    household_id: str
    version: int

class MemberDetail(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    name: str
    email: str | None = None
    role: Literal["caregiver", "older_adult"]
    phone_e164: str | None
    active: bool

class InviteCaregiverRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=2, max_length=100)
    phone_e164: str | None = Field(default=None, max_length=32)
    role: Literal["caregiver", "older_adult"] = "caregiver"
    email: str | None = Field(default=None, max_length=180)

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
    household_id: str | None = Field(default=None, max_length=64)
    elder_name: str | None = Field(default=None, max_length=100)
    phone_e164: str | None = Field(default=None, max_length=32)
    preferred_language: Literal["en", "hi", "mr"] = "en"
    fcm_device_token: str | None = Field(default=None, max_length=512)

class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(min_length=5, max_length=180)
    password: str = Field(min_length=6, max_length=128)
    expected_portal: Literal["older_adult", "caregiver"] | None = None

class FirebaseSessionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    expected_portal: Literal["older_adult", "caregiver"] | None = None
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    role: Literal["caregiver", "older_adult", "coordinator"] = "caregiver"
    organization_name: str = Field(default="Prajwalit & Roshan Home", min_length=2, max_length=120)
    household_id: str | None = Field(default=None, max_length=64)
    elder_name: str | None = Field(default=None, max_length=100)
    phone_e164: str | None = Field(default=None, max_length=32)
    preferred_language: Literal["en", "hi", "mr"] = "en"

class AccountSummaryOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    email: str
    full_name: str
    role: Literal["caregiver", "older_adult", "coordinator"]
    organization_name: str
    household_id: str
    member_id: str | None
    firebase_uid: str | None = None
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
    age: int | None = Field(default=None, ge=1, le=125)
    blood_group: str | None = Field(default=None, max_length=16)
    allergies: str | None = Field(default=None, max_length=300)
    medical_conditions: str | None = Field(default=None, max_length=400)
    share_medical_in_sos: bool = False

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
    age: int | None = None
    blood_group: str | None = None
    allergies: str | None = None
    medical_conditions: str | None = None
    share_medical_in_sos: bool = False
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
    history: list[dict[str, str]] = Field(default_factory=list, max_length=12)

class AssistantChatResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    reply: str
    triage_level: Literal["routine", "caution", "urgent"]
    suggest_sos: bool
    referenced_tasks: list[str]
    suggested_prompts: list[str]
    disclaimer: str
    provider: Literal["nvidia", "gemini", "care-engine"]
    model_used: str | None = None

class SimpleChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=1000)
    language: Literal["en", "hi", "mr"] = "en"
    household_id: str | None = Field(default=None, max_length=64)
    via_voice: bool = False
    history: list[dict[str, str]] = Field(default_factory=list, max_length=12)

class SimpleChatResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")
    success: bool
    reply: str
    triage_level: Literal["routine", "caution", "urgent"]
    suggest_sos: bool
    referenced_tasks: list[str] = Field(default_factory=list)
    suggested_prompts: list[str] = Field(default_factory=list)
    disclaimer: str
    provider: str = "nvidia"
    model_used: str | None = None

class MumbaiTimeOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    iso_timestamp: str
    local_date: str
    formatted_date: str
    formatted_time: str
    day_of_week: str
    time_zone: str
    source: Literal["google-ist", "server-ist"]
    epoch_ms: int

class CaretakerUnlockRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    passcode: str = Field(min_length=4, max_length=64)

class CaretakerUnlockOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    unlocked: bool
    caretaker_token: str
    expires_in_seconds: int
    detail: str

class DeviceTokenRegisterRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    token: str = Field(min_length=10, max_length=1024)
    platform: str = Field(default="web", max_length=32)
    member_id: str | None = None

class DeviceTokenOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    household_id: str
    member_id: str | None
    role: str
    platform: str
    token_preview: str
    created_at: str

EmergencyType = Literal[
    "fall_detected",
    "manual_sos",
    "medical_emergency",
    "no_response",
    "mobile_app_sos",
    "monitoring_critical",
    "caregiver_manual",
]
EmergencyStatus = Literal["ACTIVE", "ACKNOWLEDGED", "HELP_ON_THE_WAY", "RESOLVED", "CANCELLED"]
LocationStatus = Literal[
    "FETCHING",
    "LIVE",
    "STALE",
    "PERMISSION_DENIED",
    "UNAVAILABLE",
    "OFFLINE",
    "STOPPED",
]
EmergencySeverity = Literal["critical", "high", "moderate"]

class ResponderMedicalSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")
    elder_name: str
    age: int | None = None
    blood_group: str | None = None
    allergies: str | None = None
    medical_conditions: str | None = None
    emergency_contact: str | None = None
    consent_approved: bool = False

class EmergencyTriggerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    emergency_type: EmergencyType = "manual_sos"
    severity: EmergencySeverity = "critical"
    reason: str = Field(default="Emergency SOS alert triggered", min_length=2, max_length=300)
    is_simulation: bool = False
    elderly_person_id: str | None = None
    elderly_photo_url: str | None = Field(default=None, max_length=500)
    location_label: str | None = Field(default=None, max_length=240)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    accuracy: float | None = Field(default=None, ge=0.0, le=100_000.0)
    speed: float | None = Field(default=None, ge=0.0, le=500.0)
    heading: float | None = Field(default=None, ge=0.0, le=360.0)
    address: str | None = Field(default=None, max_length=300)
    location_status: LocationStatus | None = None
    location_timestamp: str | None = Field(default=None, max_length=64)
    location_consent: bool = True
    household_id: str | None = Field(default=None, max_length=64)
    notify_phone: str | None = Field(default=None, max_length=32)

class EmergencyLocationUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    accuracy: float | None = Field(default=None, ge=0.0, le=100_000.0)
    speed: float | None = Field(default=None, ge=0.0, le=500.0)
    heading: float | None = Field(default=None, ge=0.0, le=360.0)
    address: str | None = Field(default=None, max_length=300)
    location_status: LocationStatus = "LIVE"
    location_timestamp: str | None = Field(default=None, max_length=64)

class EmergencyActionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: str | None = Field(default=None, max_length=240)

class EmergencyOut(BaseModel):
    model_config = ConfigDict(extra="forbid")
    id: str
    household_id: str
    elderly_person_id: str
    elderly_person_name: str
    elderly_photo_url: str | None
    triggered_by_id: str
    triggered_by_name: str
    emergency_type: EmergencyType
    severity: EmergencySeverity = "critical"
    is_simulation: bool
    reason: str
    location_label: str
    latitude: float | None
    longitude: float | None
    accuracy: float | None = None
    speed: float | None = None
    heading: float | None = None
    address: str | None = None
    location_status: LocationStatus = "FETCHING"
    location_timestamp: str | None = None
    location_sharing_active: bool = True
    maps_url: str | None
    navigation_url: str | None = None
    tracking_url: str | None = None
    emergency_contact_phone: str | None
    status: EmergencyStatus
    assigned_caregivers: list[str] = Field(default_factory=list)
    notification_status: dict[str, str] = Field(default_factory=dict)
    escalation_stage: int
    escalation_log: list[str]
    silenced_at: str | None
    acknowledged_by_id: str | None
    acknowledged_by_name: str | None
    acknowledged_at: str | None
    response_time_seconds: int | None
    responding_by_id: str | None = None
    responding_by_name: str | None = None
    responding_at: str | None = None
    resolved_by_name: str | None
    resolved_at: str | None
    resolution_time_seconds: int | None
    cancelled_by_name: str | None = None
    cancelled_at: str | None = None
    expires_at: str | None = None
    updated_at: str | None = None
    responder_medical: ResponderMedicalSummary | None = None
    sha256_hash: str
    created_at: str

