from fastapi import Depends, Header, HTTPException, Path
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.db.models import Household, HouseholdMember
from app.db.session import get_db

_firebase_initialized = False


def _verify_firebase_jwt(token: str) -> str:
    global _firebase_initialized
    settings = get_settings()
    if not settings.firebase_project_id and not settings.google_application_credentials:
        raise HTTPException(status_code=401, detail="Firebase token verification not configured.")

    import firebase_admin
    from firebase_admin import auth as fb_auth

    if not _firebase_initialized and not firebase_admin._apps:
        options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
        firebase_admin.initialize_app(options=options)
        _firebase_initialized = True

    try:
        decoded = fb_auth.verify_id_token(token)
        return str(decoded["uid"])
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.") from exc


def get_verified_actor(
    household_id: str = Path(...),
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> HouseholdMember:
    household = db.get(Household, household_id)
    if not household:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")

    settings = get_settings()
    member: HouseholdMember | None = None

    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        uid = _verify_firebase_jwt(token)
        member = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.firebase_uid == uid,
                HouseholdMember.active.is_(True),
            )
        )
    elif settings.is_development and x_demo_actor:
        member = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.id == x_demo_actor,
                HouseholdMember.active.is_(True),
            )
        )
    else:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.")

    if not member:
        raise HTTPException(status_code=403, detail="Action outside viewer permissions.")
    return member


def require_caregiver(actor: HouseholdMember = Depends(get_verified_actor)) -> HouseholdMember:
    if actor.role != "caregiver":
        raise HTTPException(status_code=403, detail="Action outside viewer permissions.")
    return actor
