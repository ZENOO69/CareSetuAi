from fastapi import APIRouter, Depends, Header, HTTPException, Query
from sqlalchemy.orm import Session
from app.core.rate_limit import limit_emergency_requests
from app.core.security import verify_caretaker_token
from app.db.models import EmergencyAlert, Household, HouseholdMember
from app.db.session import get_db
from app.schemas.care import (
    EmergencyActionRequest,
    EmergencyLocationUpdateRequest,
    EmergencyOut,
    EmergencyTriggerRequest,
)
from app.services import emergency_service
from app.services.auth import resolve_member_from_credentials

emergency_router = APIRouter(
    prefix="/api/emergency",
    tags=["emergency"],
    dependencies=[Depends(limit_emergency_requests)],
)

def _require_verified_emergency_member(
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    x_consumer_mode: str | None = Header(default=None),
    x_caretaker_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> tuple[Household, HouseholdMember]:
    actor = resolve_member_from_credentials(db, None, authorization, x_demo_actor)
    if not actor:
        raise HTTPException(status_code=401, detail="Authentication required for emergency access.")
    if (x_consumer_mode or "").strip().lower() == "locked":
        if not verify_caretaker_token(x_caretaker_token, actor.household_id):
            raise HTTPException(status_code=403, detail="Caretaker password required to access household emergency state.")
    household = db.get(Household, actor.household_id)
    if not household:
        raise HTTPException(status_code=404, detail="Household not found.")
    return household, actor

def _require_emergency_and_actor(
    emergency_id: str,
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    x_consumer_mode: str | None = Header(default=None),
    x_caretaker_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> tuple[Household, HouseholdMember]:
    household, actor = _require_verified_emergency_member(
        authorization=authorization,
        x_demo_actor=x_demo_actor,
        x_consumer_mode=x_consumer_mode,
        x_caretaker_token=x_caretaker_token,
        db=db,
    )
    row = db.get(EmergencyAlert, emergency_id)
    if not row:
        raise HTTPException(status_code=404, detail="Emergency alert not found.")
    if row.household_id != household.id:
        raise HTTPException(status_code=403, detail="Unauthorized cross-household emergency access.")
    return household, actor

@emergency_router.post("/create", response_model=EmergencyOut, status_code=201, operation_id="createEmergencyApi")
def create_emergency(
    body: EmergencyTriggerRequest,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_verified_emergency_member),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    if body.household_id and body.household_id != household.id:
        raise HTTPException(status_code=403, detail="Cannot trigger emergency for another household.")
    return emergency_service.trigger_emergency(db, household, actor, body)

@emergency_router.get("/active", response_model=list[EmergencyOut], operation_id="listActiveEmergenciesApi")
def list_active_emergencies(
    ctx: tuple[Household, HouseholdMember] = Depends(_require_verified_emergency_member),
    db: Session = Depends(get_db),
) -> list[EmergencyOut]:
    household, _ = ctx
    return emergency_service.list_emergencies(db, household.id, active_only=True)

@emergency_router.get("/history", response_model=list[EmergencyOut], operation_id="listEmergencyHistoryApi")
def list_emergency_history(
    ctx: tuple[Household, HouseholdMember] = Depends(_require_verified_emergency_member),
    db: Session = Depends(get_db),
) -> list[EmergencyOut]:
    household, _ = ctx
    return emergency_service.list_emergencies(db, household.id, active_only=False)

@emergency_router.get("/{emergency_id}", response_model=EmergencyOut, operation_id="getEmergencyByIdApi")
def get_emergency_detail(
    emergency_id: str,
    track: str | None = Query(default=None),
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    x_consumer_mode: str | None = Header(default=None),
    x_caretaker_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    actor = resolve_member_from_credentials(db, None, authorization, x_demo_actor)
    if actor and (x_consumer_mode or "").strip().lower() == "locked":
        if not verify_caretaker_token(x_caretaker_token, actor.household_id):
            actor = None
    return emergency_service.get_emergency_by_id(
        db,
        emergency_id,
        actor=actor,
        tracking_token=track,
    )

@emergency_router.post("/{emergency_id}/location", response_model=EmergencyOut, operation_id="updateEmergencyLocationApi")
def update_location(
    emergency_id: str,
    body: EmergencyLocationUpdateRequest,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_emergency_and_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    return emergency_service.update_emergency_location(db, household, actor, emergency_id, body)

@emergency_router.post("/{emergency_id}/acknowledge", response_model=EmergencyOut, operation_id="acknowledgeEmergencyApi")
def acknowledge(
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_emergency_and_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    return emergency_service.acknowledge_emergency(db, household, actor, emergency_id, body)

@emergency_router.post("/{emergency_id}/respond", response_model=EmergencyOut, operation_id="respondEmergencyApi")
def respond(
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_emergency_and_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    return emergency_service.respond_emergency(db, household, actor, emergency_id, body)

@emergency_router.post("/{emergency_id}/resolve", response_model=EmergencyOut, operation_id="resolveEmergencyApi")
def resolve(
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_emergency_and_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    return emergency_service.resolve_emergency(db, household, actor, emergency_id, body)

@emergency_router.post("/{emergency_id}/cancel", response_model=EmergencyOut, operation_id="cancelEmergencyApi")
def cancel(
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_emergency_and_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    return emergency_service.cancel_emergency(db, household, actor, emergency_id, body)

@emergency_router.post("/{emergency_id}/stop-sharing", response_model=EmergencyOut, operation_id="stopEmergencySharingApi")
def stop_sharing(
    emergency_id: str,
    ctx: tuple[Household, HouseholdMember] = Depends(_require_emergency_and_actor),
    db: Session = Depends(get_db),
) -> EmergencyOut:
    household, actor = ctx
    return emergency_service.stop_location_sharing(db, household, actor, emergency_id)
