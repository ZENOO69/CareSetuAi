from fastapi import Depends, Header, HTTPException, Path
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.security import verify_caretaker_token, verify_session_token
from app.db.models import Household, HouseholdMember, UserAccount
from app.db.session import get_db
from app.services.firebase_service import get_initialized_firebase_app

def verify_firebase_jwt(token: str) -> tuple[str, str | None, str | None]:
    app = get_initialized_firebase_app()
    if not app:
        raise HTTPException(status_code=401, detail="Firebase token verification not configured.")

    from firebase_admin import auth as fb_auth

    try:
        decoded = fb_auth.verify_id_token(token, app=app)
        uid = str(decoded["uid"])
        email = str(decoded["email"]).strip().lower() if decoded.get("email") else None
        name = str(decoded["name"]).strip() if decoded.get("name") else None
        return uid, email, name
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.") from exc

def _lookup_member_by_firebase(
    db: Session,
    uid: str,
    email: str | None,
    household_id: str | None,
) -> HouseholdMember | None:
    member_query = select(HouseholdMember).where(
        HouseholdMember.firebase_uid == uid,
        HouseholdMember.active.is_(True),
    )
    if household_id:
        member_query = member_query.where(HouseholdMember.household_id == household_id)
    member = db.scalar(member_query)
    if member:
        return member

    account = db.scalar(select(UserAccount).where(UserAccount.firebase_uid == uid))
    if not account and email:
        account = db.scalar(select(UserAccount).where(UserAccount.email == email))
        if account:
            account.firebase_uid = uid
            db.commit()
    if not account or not account.member_id:
        return None
    if household_id and account.household_id != household_id:
        return None
    member = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.id == account.member_id,
            HouseholdMember.active.is_(True),
        )
    )
    if member and not member.firebase_uid:
        member.firebase_uid = uid
        db.commit()
    return member

def resolve_account_from_bearer(db: Session, authorization: str | None) -> UserAccount | None:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    claims = verify_session_token(token)
    if claims:
        return db.get(UserAccount, claims.get("sub"))
    uid, email, _ = verify_firebase_jwt(token)
    acct = db.scalar(select(UserAccount).where(UserAccount.firebase_uid == uid))
    if not acct and email:
        acct = db.scalar(select(UserAccount).where(UserAccount.email == email))
    return acct

def resolve_member_from_credentials(
    db: Session,
    household_id: str | None,
    authorization: str | None,
    demo_actor: str | None,
) -> HouseholdMember | None:
    settings = get_settings()
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        session_claims = verify_session_token(token)
        if session_claims:
            account = db.get(UserAccount, session_claims.get("sub"))
            if account and account.member_id and (not household_id or account.household_id == household_id):
                return db.scalar(
                    select(HouseholdMember).where(
                        HouseholdMember.id == account.member_id,
                        HouseholdMember.active.is_(True),
                    )
                )
        try:
            uid, email, _ = verify_firebase_jwt(token)
            return _lookup_member_by_firebase(db, uid, email, household_id)
        except HTTPException:
            return None

    if settings.is_development and demo_actor:
        query = select(HouseholdMember).where(
            HouseholdMember.id == demo_actor,
            HouseholdMember.active.is_(True),
        )
        if household_id:
            query = query.where(HouseholdMember.household_id == household_id)
        return db.scalar(query)
    return None

def get_optional_actor(
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    x_consumer_mode: str | None = Header(default=None),
    x_caretaker_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> HouseholdMember | None:
    if (x_consumer_mode or "").strip().lower() == "locked":
        if not x_caretaker_token or not verify_caretaker_token(x_caretaker_token, "home-1"):
            return None
    return resolve_member_from_credentials(db, None, authorization, x_demo_actor)

def get_verified_actor(
    household_id: str = Path(...),
    authorization: str | None = Header(default=None),
    x_demo_actor: str | None = Header(default=None),
    x_consumer_mode: str | None = Header(default=None),
    x_caretaker_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> HouseholdMember:
    settings = get_settings()
    has_bearer = bool(authorization and authorization.lower().startswith("bearer "))
    has_dev_demo = bool(settings.is_development and x_demo_actor)
    if not has_bearer and not has_dev_demo:
        raise HTTPException(status_code=401, detail="Missing or invalid sign-in.")

    household = db.get(Household, household_id)
    if not household:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")

    if (x_consumer_mode or "").strip().lower() == "locked":
        if not verify_caretaker_token(x_caretaker_token, household_id):
            raise HTTPException(
                status_code=403,
                detail="Consumer mode is active. Enter the Caretaker Password to unlock household data.",
            )

    member: HouseholdMember | None = None

    if has_bearer and authorization:
        token = authorization.split(" ", 1)[1].strip()
        session_claims = verify_session_token(token)
        if session_claims:
            account = db.get(UserAccount, session_claims.get("sub"))
            if (
                account
                and account.household_id == household_id
                and account.member_id
            ):
                member = db.scalar(
                    select(HouseholdMember).where(
                        HouseholdMember.id == account.member_id,
                        HouseholdMember.household_id == household_id,
                        HouseholdMember.active.is_(True),
                    )
                )
        else:
            uid, email, _ = verify_firebase_jwt(token)
            member = _lookup_member_by_firebase(db, uid, email, household_id)
    elif has_dev_demo and x_demo_actor:
        member = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household_id,
                HouseholdMember.id == x_demo_actor,
                HouseholdMember.active.is_(True),
            )
        )

    if not member:
        raise HTTPException(status_code=403, detail="Action outside viewer permissions.")
    return member

def require_caregiver(actor: HouseholdMember = Depends(get_verified_actor)) -> HouseholdMember:
    if actor.role != "caregiver":
        raise HTTPException(status_code=403, detail="Action outside viewer permissions.")
    return actor
