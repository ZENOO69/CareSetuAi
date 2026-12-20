import hmac
from fastapi import APIRouter, Depends, Header, HTTPException, Query, WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.rate_limit import limit_chat_requests, limit_emergency_requests
from app.core.security import (
    create_caretaker_token,
    verify_caretaker_token,
    verify_password,
    verify_session_token,
)
from app.db.models import Household, HouseholdMember, UserAccount
from app.db.session import SessionLocal, get_db
from app.schemas.care import (
    AccountSummaryOut,
    AssistantChatRequest,
    AssistantChatResponse,
    AuthResponse,
    CaretakerUnlockOut,
    CaretakerUnlockRequest,
    Change,
    CreateTaskRequest,
    DayPlan,
    DeleteTaskOut,
    DeviceTokenOut,
    DeviceTokenRegisterRequest,
    EmergencyActionRequest,
    EmergencyLocationUpdateRequest,
    EmergencyOut,
    EmergencyTriggerRequest,
    FcmTestOut,
    FcmTestRequest,
    FirebaseSessionRequest,
    FirebaseStatusOut,
    FirestoreSyncOut,
    HouseholdSetupOut,
    HouseholdSetupRequest,
    InviteCaregiverRequest,
    LoginRequest,
    MemberDetail,
    MumbaiTimeOut,
    Offer,
    Problem,
    ProfileIntakeRequest,
    ProfileRecordOut,
    RecordBookResponse,
    RegisterRequest,
    Reply,
    SosAlertOut,
    SosTriggerRequest,
    Task,
    UpdateTaskRequest,
    WellnessCreateRequest,
    WellnessEntryOut,
)
from app.services import (
    account_service,
    assistant_service,
    care_service,
    emergency_service,
    firebase_service,
    sos_service,
    time_service,
)
from app.services.auth import (
    get_optional_actor,
    get_verified_actor,
    require_caregiver,
    resolve_account_from_bearer,
    resolve_member_from_credentials,
)

router = APIRouter(prefix="/api/v1")

PROBLEM_RESPONSES = {
    401: {"model": Problem, "description": "Missing or invalid sign-in."},
    403: {"model": Problem, "description": "Action outside viewer permissions."},
    404: {"model": Problem, "description": "Resource unavailable in this household."},
    409: {"model": Problem, "description": "State changed or request already resolved."},
}

def _require_household(db: Session, household_id: str) -> Household:
    household = db.get(Household, household_id)
    if not household:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")
    return household

@router.post(
    "/auth/register",
    response_model=AuthResponse,
    status_code=201,
    operation_id="registerAccount",
    responses=PROBLEM_RESPONSES,
)
def register_account(body: RegisterRequest, db: Session = Depends(get_db)) -> AuthResponse:
    return account_service.register_account(db, body)

@router.post(
    "/auth/login",
    response_model=AuthResponse,
    operation_id="loginAccount",
    responses=PROBLEM_RESPONSES,
)
def login_account(body: LoginRequest, db: Session = Depends(get_db)) -> AuthResponse:
    return account_service.login_account(db, body)

@router.post(
    "/auth/firebase-session",
    response_model=AuthResponse,
    operation_id="authenticateFirebaseSession",
    responses=PROBLEM_RESPONSES,
)
def authenticate_firebase_session(
    body: FirebaseSessionRequest,
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AuthResponse:
    return account_service.authenticate_firebase_session(db, authorization, body)

@router.get(
    "/auth/me",
    response_model=AccountSummaryOut,
    operation_id="getCurrentAccount",
    responses=PROBLEM_RESPONSES,
)
def get_current_account(
    authorization: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> AccountSummaryOut:
    account = resolve_account_from_bearer(db, authorization)
    if not account:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.")
    return account_service._to_account_out(account)

@router.get(
    "/system/time",
    response_model=MumbaiTimeOut,
    operation_id="getMumbaiTime",
)
def get_mumbai_time() -> MumbaiTimeOut:
    return MumbaiTimeOut(**time_service.get_mumbai_time_info(sync_google=True))

@router.get(
    "/system/firebase-status",
    response_model=FirebaseStatusOut,
    operation_id="getFirebaseStatus",
)
def get_firebase_status(db: Session = Depends(get_db)) -> FirebaseStatusOut:
    return firebase_service.check_firebase_status(db)

@router.post(
    "/system/fcm-test",
    response_model=FcmTestOut,
    operation_id="testFcmDispatch",
)
def test_fcm_dispatch(body: FcmTestRequest) -> FcmTestOut:
    return firebase_service.send_fcm_notification(body.device_token, dry_run=body.dry_run)

@router.post(
    "/system/sync-firestore",
    response_model=FirestoreSyncOut,
    operation_id="syncFirestoreDatabase",
)
def sync_firestore_database(
    household_id: str = "home-1",
    db: Session = Depends(get_db),
) -> FirestoreSyncOut:
    result = firebase_service.sync_household_to_firestore(db, household_id)
    return FirestoreSyncOut(**result)

@router.get(
    "/profiles",
    response_model=list[ProfileRecordOut],
    operation_id="listProfiles",
    responses=PROBLEM_RESPONSES,
)
def list_profiles(
    household_id: str = "home-1",
    _actor: HouseholdMember | None = Depends(get_optional_actor),
    db: Session = Depends(get_db),
) -> list[ProfileRecordOut]:
    if not _actor:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.")
    if _actor.role != "caregiver" or _actor.household_id != household_id:
        raise HTTPException(status_code=403, detail="Action outside viewer permissions.")
    return account_service.list_profiles(db, household_id)

@router.post(
    "/profiles",
    response_model=ProfileRecordOut,
    status_code=201,
    operation_id="saveProfileIntake",
    responses=PROBLEM_RESPONSES,
)
def save_profile_intake(
    body: ProfileIntakeRequest,
    actor: HouseholdMember | None = Depends(get_optional_actor),
    db: Session = Depends(get_db),
) -> ProfileRecordOut:
    if not actor:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.")
    return account_service.save_profile_intake(db, actor, body)

@router.get(
    "/households/{household_id}/today",
    response_model=DayPlan,
    operation_id="getToday",
    responses=PROBLEM_RESPONSES,
)
def get_today(
    household_id: str,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> DayPlan:
    household = _require_household(db, household_id)
    return care_service.get_day_plan(db, household, actor)

@router.put(
    "/households/{household_id}/setup",
    response_model=HouseholdSetupOut,
    operation_id="updateHouseholdSetup",
    responses=PROBLEM_RESPONSES,
)
def update_household_setup(
    household_id: str,
    body: HouseholdSetupRequest,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> HouseholdSetupOut:
    household = _require_household(db, household_id)
    return care_service.update_household_setup(db, household, actor, body)

@router.post(
    "/households/{household_id}/tasks",
    response_model=Task,
    status_code=201,
    operation_id="createTask",
    responses=PROBLEM_RESPONSES,
)
def create_task(
    household_id: str,
    body: CreateTaskRequest,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> Task:
    household = _require_household(db, household_id)
    return care_service.create_task(db, household, actor, body)

@router.patch(
    "/households/{household_id}/tasks/{task_id}",
    response_model=Task,
    operation_id="updateTask",
    responses=PROBLEM_RESPONSES,
)
def update_task(
    household_id: str,
    task_id: str,
    body: UpdateTaskRequest,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> Task:
    household = _require_household(db, household_id)
    return care_service.update_task(db, household, actor, task_id, body)

@router.delete(
    "/households/{household_id}/tasks/{task_id}",
    response_model=DeleteTaskOut,
    operation_id="deleteTask",
    responses=PROBLEM_RESPONSES,
)
def delete_task(
    household_id: str,
    task_id: str,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> DeleteTaskOut:
    household = _require_household(db, household_id)
    return care_service.delete_task(db, household, actor, task_id)

@router.post(
    "/households/{household_id}/tasks/{task_id}/handovers",
    response_model=Task,
    status_code=201,
    operation_id="requestHandover",
    responses=PROBLEM_RESPONSES,
)
def request_handover(
    household_id: str,
    task_id: str,
    body: Offer,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> Task:
    household = _require_household(db, household_id)
    return care_service.request_handover(
        db=db,
        household=household,
        actor=actor,
        task_id=task_id,
        recipient_id=body.recipient_id,
        expected_version=body.expected_version,
    )

@router.post(
    "/households/{household_id}/handovers/{handover_id}/response",
    response_model=Task,
    operation_id="respondToHandover",
    responses=PROBLEM_RESPONSES,
)
def respond_to_handover(
    household_id: str,
    handover_id: str,
    body: Reply,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> Task:
    household = _require_household(db, household_id)
    return care_service.respond_to_handover(
        db=db,
        household=household,
        actor=actor,
        handover_id=handover_id,
        decision=body.decision,
        expected_version=body.expected_version,
    )

@router.post(
    "/households/{household_id}/tasks/{task_id}/complete",
    response_model=Task,
    operation_id="completeTask",
    responses=PROBLEM_RESPONSES,
)
def complete_task(
    household_id: str,
    task_id: str,
    body: Change,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> Task:
    household = _require_household(db, household_id)
    return care_service.complete_task(
        db=db,
        household=household,
        actor=actor,
        task_id=task_id,
        expected_version=body.expected_version,
    )

@router.get(
    "/households/{household_id}/members",
    response_model=list[MemberDetail],
    operation_id="listMembers",
    responses=PROBLEM_RESPONSES,
)
def list_members(
    household_id: str,
    _actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> list[MemberDetail]:
    _require_household(db, household_id)
    return care_service.list_members(db, household_id)

@router.post(
    "/households/{household_id}/members",
    response_model=MemberDetail,
    status_code=201,
    operation_id="inviteCaregiver",
    responses=PROBLEM_RESPONSES,
)
def invite_caregiver(
    household_id: str,
    body: InviteCaregiverRequest,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> MemberDetail:
    household = _require_household(db, household_id)
    return care_service.invite_caregiver(db, household, actor, body)

@router.post(
    "/households/{household_id}/members/{member_id}/revoke",
    response_model=MemberDetail,
    operation_id="revokeMemberAccess",
    responses=PROBLEM_RESPONSES,
)
def revoke_member_access(
    household_id: str,
    member_id: str,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> MemberDetail:
    household = _require_household(db, household_id)
    return care_service.revoke_member_access(db, household, actor, member_id)

@router.get(
    "/households/{household_id}/wellness",
    response_model=list[WellnessEntryOut],
    operation_id="listWellnessEntries",
    responses=PROBLEM_RESPONSES,
)
def list_wellness_entries(
    household_id: str,
    _actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> list[WellnessEntryOut]:
    _require_household(db, household_id)
    return care_service.list_wellness_entries(db, household_id)

@router.post(
    "/households/{household_id}/wellness",
    response_model=WellnessEntryOut,
    status_code=201,
    operation_id="addWellnessEntry",
    responses=PROBLEM_RESPONSES,
)
def add_wellness_entry(
    household_id: str,
    body: WellnessCreateRequest,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> WellnessEntryOut:
    household = _require_household(db, household_id)
    return care_service.add_wellness_entry(db, household, actor, body)

@router.get(
    "/households/{household_id}/history",
    response_model=RecordBookResponse,
    operation_id="getRecordBook",
    responses=PROBLEM_RESPONSES,
)
def get_record_book(
    household_id: str,
    _actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> RecordBookResponse:
    _require_household(db, household_id)
    return care_service.get_record_book(db, household_id)

@router.get(
    "/households/{household_id}/sos",
    response_model=list[SosAlertOut],
    operation_id="listSosAlerts",
    responses=PROBLEM_RESPONSES,
)
def list_sos_alerts(
    household_id: str,
    _actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> list[SosAlertOut]:
    _require_household(db, household_id)
    return sos_service.list_sos_alerts(db, household_id)

@router.post(
    "/households/{household_id}/sos",
    response_model=SosAlertOut,
    status_code=201,
    operation_id="triggerSosAlert",
    responses=PROBLEM_RESPONSES,
)
def trigger_sos_alert(
    household_id: str,
    body: SosTriggerRequest,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> SosAlertOut:
    household = _require_household(db, household_id)
    return sos_service.trigger_sos_alert(db, household, actor, body)

@router.post(
    "/households/{household_id}/assistant/chat",
    response_model=AssistantChatResponse,
    operation_id="chatHealthAssistant",
    responses=PROBLEM_RESPONSES,
    dependencies=[Depends(limit_chat_requests)],
)
def chat_health_assistant(
    household_id: str,
    body: AssistantChatRequest,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> AssistantChatResponse:
    household = _require_household(db, household_id)
    return assistant_service.answer_health_query(
        db=db,
        household=household,
        actor=actor,
        message=body.message,
        language=body.language,
        history=body.history,
    )

@router.post(
    "/households/{household_id}/caretaker-unlock",
    response_model=CaretakerUnlockOut,
    operation_id="unlockCaretakerAccess",
    responses=PROBLEM_RESPONSES,
)
def unlock_caretaker_access(
    household_id: str,
    body: CaretakerUnlockRequest,
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> CaretakerUnlockOut:
    household = _require_household(db, household_id)
    settings = get_settings()
    candidate = body.passcode.strip()

    if household.caretaker_passcode_hash and household.caretaker_passcode_salt:
        ok = verify_password(
            candidate,
            household.caretaker_passcode_hash,
            household.caretaker_passcode_salt,
        )
    elif not settings.is_development and settings.default_caretaker_code_in_use:
        raise HTTPException(
            status_code=503,
            detail="Household caretaker passcode is not configured for production.",
        )
    else:
        expected = settings.caretaker_access_code.strip() or "care2026"
        ok = hmac.compare_digest(candidate, expected)

    if not ok:
        raise HTTPException(
            status_code=401,
            detail="Incorrect caretaker password. Access to caretaker & elder data remains locked.",
        )

    actor = resolve_member_from_credentials(db, household_id, authorization, x_demo_actor)
    actor_id = actor.id if actor else "caretaker-verified"
    ttl = 14_400
    token = create_caretaker_token(household_id, actor_id, ttl_seconds=ttl)
    return CaretakerUnlockOut(
        unlocked=True,
        caretaker_token=token,
        expires_in_seconds=ttl,
        detail="Caretaker access unlocked for this session.",
    )

@router.post(
    "/households/{household_id}/push-tokens",
    response_model=DeviceTokenOut,
    status_code=201,
    operation_id="registerPushToken",
    responses=PROBLEM_RESPONSES,
)
def register_push_token(
    household_id: str,
    body: DeviceTokenRegisterRequest,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> DeviceTokenOut:
    _require_household(db, household_id)
    return firebase_service.register_device_token(
        db,
        household_id,
        actor,
        token=body.token,
        platform=body.platform,
        member_id=body.member_id,
    )

@router.get(
    "/households/{household_id}/emergencies",
    response_model=list[EmergencyOut],
    operation_id="listEmergencies",
    responses=PROBLEM_RESPONSES,
)
def list_emergencies(
    household_id: str,
    _actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> list[EmergencyOut]:
    _require_household(db, household_id)
    return emergency_service.list_emergencies(db, household_id)

@router.post(
    "/households/{household_id}/emergencies",
    response_model=EmergencyOut,
    status_code=201,
    operation_id="triggerEmergency",
    responses=PROBLEM_RESPONSES,
    dependencies=[Depends(limit_emergency_requests)],
)
def trigger_emergency(
    household_id: str,
    body: EmergencyTriggerRequest,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.trigger_emergency(db, household, actor, body)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/silence",
    response_model=EmergencyOut,
    operation_id="silenceEmergency",
    responses=PROBLEM_RESPONSES,
)
def silence_emergency(
    household_id: str,
    emergency_id: str,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.silence_emergency(db, household, actor, emergency_id)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/acknowledge",
    response_model=EmergencyOut,
    operation_id="acknowledgeEmergency",
    responses=PROBLEM_RESPONSES,
)
def acknowledge_emergency(
    household_id: str,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.acknowledge_emergency(db, household, actor, emergency_id, body)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/location",
    response_model=EmergencyOut,
    operation_id="updateEmergencyLocation",
    responses=PROBLEM_RESPONSES,
)
def update_emergency_location(
    household_id: str,
    emergency_id: str,
    body: EmergencyLocationUpdateRequest,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.update_emergency_location(db, household, actor, emergency_id, body)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/respond",
    response_model=EmergencyOut,
    operation_id="respondEmergency",
    responses=PROBLEM_RESPONSES,
)
def respond_emergency(
    household_id: str,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    actor: HouseholdMember = Depends(require_caregiver),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.respond_emergency(db, household, actor, emergency_id, body)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/cancel",
    response_model=EmergencyOut,
    operation_id="cancelEmergency",
    responses=PROBLEM_RESPONSES,
)
def cancel_emergency(
    household_id: str,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.cancel_emergency(db, household, actor, emergency_id, body)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/stop-sharing",
    response_model=EmergencyOut,
    operation_id="stopEmergencySharing",
    responses=PROBLEM_RESPONSES,
)
def stop_emergency_sharing(
    household_id: str,
    emergency_id: str,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.stop_location_sharing(db, household, actor, emergency_id)

@router.post(
    "/households/{household_id}/emergencies/{emergency_id}/resolve",
    response_model=EmergencyOut,
    operation_id="resolveEmergency",
    responses=PROBLEM_RESPONSES,
)
def resolve_emergency(
    household_id: str,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    actor: HouseholdMember = Depends(get_verified_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household = _require_household(db, household_id)
    return emergency_service.resolve_emergency(db, household, actor, emergency_id, body)

@router.websocket("/ws/households/{household_id}/emergencies")
async def emergency_websocket(
    websocket: WebSocket,
    household_id: str,
    demo_actor: str | None = Query(default=None),
    token: str | None = Query(default=None),
    consumer_mode: str | None = Query(default=None),
    caretaker_token: str | None = Query(default=None),
) -> None:
    if (consumer_mode or "").strip().lower() == "locked":
        if not verify_caretaker_token(caretaker_token, household_id):
            await websocket.close(code=4403)
            return

    auth_header = f"Bearer {token}" if token else None
    with SessionLocal() as db:
        household = db.get(Household, household_id)
        actor = resolve_member_from_credentials(db, household_id, auth_header, demo_actor)
        if not household or not actor:
            await websocket.close(code=4401)
            return
        initial = [item.model_dump() for item in emergency_service.list_emergencies(db, household_id)]

    await emergency_service.emergency_ws_manager.connect(household_id, websocket)
    try:
        await websocket.send_json({"event": "snapshot", "emergencies": initial})
        while True:
            msg = await websocket.receive_text()
            if msg == "ping":
                await websocket.send_json({"event": "pong"})
    except WebSocketDisconnect:
        emergency_service.emergency_ws_manager.disconnect(household_id, websocket)
    except Exception:
        emergency_service.emergency_ws_manager.disconnect(household_id, websocket)

