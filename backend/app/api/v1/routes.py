from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.db.models import Household, HouseholdMember
from app.db.session import get_db
from app.schemas.care import (
    Change,
    CreateTaskRequest,
    DayPlan,
    InviteCaregiverRequest,
    MemberDetail,
    Offer,
    Problem,
    RecordBookResponse,
    Reply,
    SosAlertOut,
    SosTriggerRequest,
    Task,
    WellnessCreateRequest,
    WellnessEntryOut,
)
from app.services import care_service, sos_service
from app.services.auth import get_verified_actor, require_caregiver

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
    actor: HouseholdMember = Depends(require_caregiver),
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
