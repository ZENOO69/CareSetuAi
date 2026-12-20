from uuid import uuid4
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.security import (
    compute_sha256_chain,
    create_session_token,
    decrypt_text,
    encrypt_text,
    hash_password,
    verify_password,
)
from app.db.models import CareProfile, Household, HouseholdMember, UserAccount
from app.schemas.care import (
    AccountSummaryOut,
    AuthResponse,
    FirebaseSessionRequest,
    LoginRequest,
    ProfileIntakeRequest,
    ProfileRecordOut,
    RegisterRequest,
)
from app.services.auth import verify_firebase_jwt
from app.services.care_service import append_record_book_entry, now_in_zone
from app.services.firebase_service import get_initialized_firebase_app, sync_doc_to_firestore, sync_profile_to_firestore

def _to_account_out(account: UserAccount) -> AccountSummaryOut:
    return AccountSummaryOut(
        id=account.id,
        email=account.email,
        full_name=account.full_name,
        role=account.role,
        organization_name=account.organization_name,
        household_id=account.household_id,
        member_id=account.member_id,
        firebase_uid=account.firebase_uid,
        phone_e164=account.phone_e164,
        preferred_language=account.preferred_language,
        hash_algorithm=account.hash_algorithm,
        firestore_synced=account.firestore_synced,
        created_at=account.created_at,
    )

def _sync_firebase_auth_user(
    *,
    email: str,
    password: str,
    full_name: str,
    member_role: str,
    household_id: str,
) -> str | None:
    app = get_initialized_firebase_app()
    if not app:
        return None
    try:
        from firebase_admin import auth as fb_auth

        try:
            user = fb_auth.get_user_by_email(email, app=app)
        except Exception:
            user = fb_auth.create_user(email=email, password=password, display_name=full_name, app=app)
        fb_auth.set_custom_user_claims(
            user.uid,
            {"role": member_role, "household_id": household_id},
            app=app,
        )
        return str(user.uid)
    except Exception:
        return None

def _assert_portal_role(account_role: str, expected_portal: str | None) -> None:
    if not expected_portal:
        return
    is_elder = account_role == "older_adult"
    if expected_portal == "older_adult" and not is_elder:
        raise HTTPException(
            status_code=403,
            detail="This account is registered as a Family Caregiver. Please use the Family Caregiver Login portal.",
        )
    if expected_portal == "caregiver" and is_elder:
        raise HTTPException(
            status_code=403,
            detail="This account is registered as an Elderly Family Member. Please use the Elderly Member Login portal.",
        )

def _find_invited_member(
    db: Session,
    email: str,
    requested_household_id: str | None,
) -> HouseholdMember | None:
    clean_email = email.strip().lower()
    if not clean_email:
        return None
    query = select(HouseholdMember).where(
        HouseholdMember.email == clean_email,
        HouseholdMember.active.is_(True),
    )
    if requested_household_id and requested_household_id.strip():
        query = query.where(HouseholdMember.household_id == requested_household_id.strip())
    return db.scalar(query.order_by(HouseholdMember.created_at.desc()).limit(1))

def _claim_or_create_member(
    db: Session,
    *,
    household: Household,
    normalized_email: str,
    display_name: str,
    member_role: str,
    fb_uid: str | None,
    phone_e164: str | None,
    ts: str,
    invited: HouseholdMember | None = None,
) -> HouseholdMember:
    existing_member = invited
    if existing_member and existing_member.household_id == household.id:
        existing_member.name = display_name
        existing_member.email = normalized_email
        existing_member.role = member_role
        if fb_uid:
            existing_member.firebase_uid = fb_uid
        if phone_e164:
            existing_member.phone_e164 = phone_e164
        db.flush()
        return existing_member

    if member_role == "older_adult":
        claimed_account_members = select(UserAccount.member_id).where(UserAccount.member_id.is_not(None))
        unlinked_elder = db.scalar(
            select(HouseholdMember)
            .where(
                HouseholdMember.household_id == household.id,
                HouseholdMember.role == "older_adult",
                HouseholdMember.active.is_(True),
                HouseholdMember.firebase_uid.is_(None),
                HouseholdMember.id.not_in(claimed_account_members),
            )
            .order_by(HouseholdMember.created_at.asc())
            .limit(1)
        )
        if unlinked_elder:
            unlinked_elder.name = display_name
            unlinked_elder.email = normalized_email
            if fb_uid:
                unlinked_elder.firebase_uid = fb_uid
            if phone_e164:
                unlinked_elder.phone_e164 = phone_e164
            db.flush()
            return unlinked_elder

    member = HouseholdMember(
        id=f"mem-{uuid4().hex[:8]}",
        household_id=household.id,
        firebase_uid=fb_uid,
        name=display_name,
        email=normalized_email,
        role=member_role,
        phone_e164=phone_e164,
        active=True,
        created_at=ts,
    )
    db.add(member)
    db.flush()
    return member

def _sync_member_to_firestore(household_id: str, member: HouseholdMember, fb_uid: str | None) -> None:
    payload = {
        "id": member.id,
        "firebase_uid": fb_uid,
        "name": member.name,
        "email": member.email,
        "role": member.role,
        "active": member.active,
        "created_at": member.created_at,
    }
    sync_doc_to_firestore(f"households/{household_id}/members/{member.id}", payload)
    if fb_uid:
        sync_doc_to_firestore(f"households/{household_id}/members/{fb_uid}", payload)

def _ensure_household(db: Session, household_id: str | None, org_name: str) -> Household:
    target_id = (household_id or "").strip() or (
        "home-1" if get_settings().is_development else f"home-{uuid4().hex[:8]}"
    )
    household = db.get(Household, target_id)
    if household:
        return household
    household = Household(
        id=target_id,
        name=org_name,
        time_zone="Asia/Kolkata",
        created_at=now_in_zone("Asia/Kolkata"),
    )
    db.add(household)
    db.flush()
    return household

def register_account(db: Session, body: RegisterRequest) -> AuthResponse:
    normalized_email = body.email.strip().lower()
    existing = db.scalar(select(UserAccount).where(UserAccount.email == normalized_email))
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    invited_member = _find_invited_member(db, normalized_email, body.household_id)
    target_household_id = (
        body.household_id.strip()
        if body.household_id and body.household_id.strip()
        else (invited_member.household_id if invited_member else None)
    )
    household = _ensure_household(db, target_household_id, body.organization_name.strip())
    if not body.household_id or not body.household_id.strip():
        if not invited_member:
            household.name = body.organization_name.strip()
    ts = now_in_zone(household.time_zone)

    requested_elder = (
        body.full_name.strip()
        if body.role == "older_adult"
        else (body.elder_name.strip() if body.elder_name and body.elder_name.strip() else None)
    )
    if requested_elder:
        existing_elder = db.scalar(
            select(HouseholdMember)
            .where(
                HouseholdMember.household_id == household.id,
                HouseholdMember.role == "older_adult",
                HouseholdMember.active.is_(True),
            )
            .limit(1)
        )
        if existing_elder:
            existing_elder.name = requested_elder

    member_role = (
        invited_member.role
        if invited_member and not body.household_id
        else ("older_adult" if body.role == "older_adult" else "caregiver")
    )
    fb_uid = _sync_firebase_auth_user(
        email=normalized_email,
        password=body.password,
        full_name=body.full_name.strip(),
        member_role=member_role,
        household_id=household.id,
    )
    member = _claim_or_create_member(
        db,
        household=household,
        normalized_email=normalized_email,
        display_name=body.full_name.strip(),
        member_role=member_role,
        fb_uid=fb_uid,
        phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
        ts=ts,
        invited=invited_member,
    )

    pw_hash, pw_salt = hash_password(body.password)
    account_id = f"acc-{uuid4().hex[:8]}"

    synced, doc_path = sync_profile_to_firestore(
        "user_accounts",
        account_id,
        {
            "id": account_id,
            "firebase_uid": fb_uid,
            "email": normalized_email,
            "full_name": body.full_name.strip(),
            "role": member_role,
            "organization_name": household.name,
            "household_id": household.id,
            "preferred_language": body.preferred_language,
            "has_fcm_token": bool(body.fcm_device_token),
            "created_at": ts,
        },
    )
    _sync_member_to_firestore(household.id, member, fb_uid)

    account = UserAccount(
        id=account_id,
        email=normalized_email,
        password_hash=pw_hash,
        password_salt=pw_salt,
        hash_algorithm="pbkdf2_hmac_sha256",
        full_name=body.full_name.strip(),
        role=body.role,
        organization_name=body.organization_name.strip(),
        household_id=household.id,
        member_id=member.id,
        phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
        preferred_language=body.preferred_language,
        fcm_device_token=body.fcm_device_token.strip() if body.fcm_device_token else None,
        firebase_uid=fb_uid,
        firestore_synced=synced,
        created_at=ts,
    )
    db.add(account)
    db.flush()

    encrypted_notes = encrypt_text("Account created during registration.")
    profile_hash = compute_sha256_chain("PROFILE", normalized_email, ts, account_id, "account.created")
    db.add(
        CareProfile(
            id=f"prof-{uuid4().hex[:8]}",
            account_id=account_id,
            household_id=household.id,
            full_name=account.full_name,
            email=account.email,
            role=account.role,
            organization_name=account.organization_name,
            phone_e164=account.phone_e164,
            emergency_contact_name=None,
            emergency_contact_phone=None,
            encrypted_care_notes=encrypted_notes,
            sha256_hash=profile_hash,
            fcm_device_token=account.fcm_device_token,
            firestore_synced=synced,
            firestore_doc_path=doc_path,
            created_at=ts,
        )
    )

    append_record_book_entry(
        db,
        household.id,
        "account.registered",
        member,
        {"account_id": account_id, "summary": f"Registered {account.full_name} ({account.role})"},
        ts,
    )
    db.commit()
    db.refresh(account)

    token = create_session_token(account.id, account.household_id, account.role)
    return AuthResponse(access_token=token, account=_to_account_out(account))

def login_account(db: Session, body: LoginRequest) -> AuthResponse:
    normalized_email = body.email.strip().lower()
    account = db.scalar(select(UserAccount).where(UserAccount.email == normalized_email))
    if not account or not verify_password(body.password, account.password_hash, account.password_salt):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    _assert_portal_role(account.role, body.expected_portal)

    member = db.get(HouseholdMember, account.member_id) if account.member_id else None
    if member and not member.active:
        raise HTTPException(status_code=403, detail="Account access has been revoked by a family caregiver.")

    token = create_session_token(account.id, account.household_id, account.role)
    return AuthResponse(access_token=token, account=_to_account_out(account))

def authenticate_firebase_session(
    db: Session,
    authorization: str | None,
    body: FirebaseSessionRequest,
) -> AuthResponse:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing Firebase ID token.")
    raw_token = authorization.split(" ", 1)[1].strip()
    uid, verified_email, verified_name = verify_firebase_jwt(raw_token)

    account = db.scalar(select(UserAccount).where(UserAccount.firebase_uid == uid))
    if not account and verified_email:
        account = db.scalar(select(UserAccount).where(UserAccount.email == verified_email))
        if account:
            account.firebase_uid = uid
            if account.member_id:
                existing_member = db.get(HouseholdMember, account.member_id)
                if existing_member and not existing_member.firebase_uid:
                    existing_member.firebase_uid = uid
            db.commit()
            db.refresh(account)

    if account:
        _assert_portal_role(account.role, body.expected_portal)
        member = db.get(HouseholdMember, account.member_id) if account.member_id else None
        if member and not member.active:
            raise HTTPException(status_code=403, detail="Account access has been revoked by a family caregiver.")
        if member:
            _sync_member_to_firestore(account.household_id, member, uid)
        app = get_initialized_firebase_app()
        if app:
            try:
                from firebase_admin import auth as fb_auth

                fb_auth.set_custom_user_claims(
                    uid,
                    {"role": account.role, "household_id": account.household_id},
                    app=app,
                )
            except Exception:
                pass
        token = create_session_token(account.id, account.household_id, account.role)
        return AuthResponse(access_token=token, account=_to_account_out(account))

    if not verified_email:
        raise HTTPException(status_code=400, detail="Firebase account must have a verified email address.")

    invited_member = _find_invited_member(db, verified_email, body.household_id)
    role_to_assign = body.expected_portal or (invited_member.role if invited_member else body.role)
    target_household_id = (
        body.household_id.strip()
        if body.household_id and body.household_id.strip()
        else (invited_member.household_id if invited_member else None)
    )
    household = _ensure_household(db, target_household_id, body.organization_name.strip())
    ts = now_in_zone(household.time_zone)
    display_name = (body.full_name or verified_name or verified_email.split("@", 1)[0]).strip()
    member_role = "older_adult" if role_to_assign == "older_adult" else "caregiver"

    member = _claim_or_create_member(
        db,
        household=household,
        normalized_email=verified_email,
        display_name=display_name,
        member_role=member_role,
        fb_uid=uid,
        phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
        ts=ts,
        invited=invited_member,
    )

    pw_hash, pw_salt = hash_password(uuid4().hex)
    account_id = f"acc-{uuid4().hex[:8]}"
    account = UserAccount(
        id=account_id,
        email=verified_email,
        password_hash=pw_hash,
        password_salt=pw_salt,
        hash_algorithm="firebase_uid_verified",
        full_name=display_name,
        role=member_role,
        organization_name=household.name,
        household_id=household.id,
        member_id=member.id,
        phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
        preferred_language=body.preferred_language,
        fcm_device_token=None,
        firebase_uid=uid,
        firestore_synced=True,
        created_at=ts,
    )
    db.add(account)
    db.flush()
    append_record_book_entry(
        db,
        household.id,
        "account.firebase_synced",
        member,
        {"account_id": account_id, "summary": f"Firebase authenticated {display_name} ({member_role})"},
        ts,
    )
    db.commit()
    db.refresh(account)

    _sync_member_to_firestore(household.id, member, uid)
    sync_profile_to_firestore(
        "user_accounts",
        account.id,
        {
            "id": account.id,
            "firebase_uid": uid,
            "email": verified_email,
            "full_name": display_name,
            "role": member_role,
            "organization_name": household.name,
            "household_id": household.id,
            "preferred_language": body.preferred_language,
            "has_fcm_token": False,
            "created_at": ts,
        },
    )

    app = get_initialized_firebase_app()
    if app:
        try:
            from firebase_admin import auth as fb_auth

            fb_auth.set_custom_user_claims(
                uid, {"role": member_role, "household_id": household.id}, app=app
            )
        except Exception:
            pass

    token = create_session_token(account.id, account.household_id, account.role)
    return AuthResponse(access_token=token, account=_to_account_out(account))

def save_profile_intake(
    db: Session,
    actor: HouseholdMember | None,
    body: ProfileIntakeRequest,
) -> ProfileRecordOut:
    if not actor or actor.role != "caregiver":
        raise HTTPException(status_code=403, detail="Only authorized caregivers can save care profiles.")
    household = _ensure_household(db, actor.household_id, body.organization_name.strip())
    household.name = body.organization_name.strip()
    ts = now_in_zone(household.time_zone)
    normalized_email = body.email.strip().lower()

    if body.role == "older_adult":
        existing_elder = db.scalar(
            select(HouseholdMember)
            .where(
                HouseholdMember.household_id == household.id,
                HouseholdMember.role == "older_adult",
                HouseholdMember.active.is_(True),
            )
            .limit(1)
        )
        if existing_elder:
            existing_elder.name = body.full_name.strip()

    account = db.scalar(select(UserAccount).where(UserAccount.email == normalized_email))
    if not account and body.password:
        pw_hash, pw_salt = hash_password(body.password)
        member_role = "older_adult" if body.role == "older_adult" else "caregiver"
        member = HouseholdMember(
            id=f"mem-{uuid4().hex[:8]}",
            household_id=household.id,
            firebase_uid=None,
            name=body.full_name.strip(),
            role=member_role,
            phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
            active=True,
            created_at=ts,
        )
        db.add(member)
        db.flush()

        account = UserAccount(
            id=f"acc-{uuid4().hex[:8]}",
            email=normalized_email,
            password_hash=pw_hash,
            password_salt=pw_salt,
            hash_algorithm="pbkdf2_hmac_sha256",
            full_name=body.full_name.strip(),
            role=body.role,
            organization_name=body.organization_name.strip(),
            household_id=household.id,
            member_id=member.id,
            phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
            preferred_language="en",
            fcm_device_token=body.fcm_device_token.strip() if body.fcm_device_token else None,
            firebase_uid=None,
            firestore_synced=False,
            created_at=ts,
        )
        db.add(account)
        db.flush()

    profile_id = f"prof-{uuid4().hex[:8]}"
    encrypted_notes = encrypt_text(body.care_notes.strip())
    digest = compute_sha256_chain("INTAKE", encrypted_notes, ts, normalized_email, "profile.saved")

    synced, doc_path = sync_profile_to_firestore(
        "care_profiles",
        profile_id,
        {
            "id": profile_id,
            "full_name": body.full_name.strip(),
            "email": normalized_email,
            "role": body.role,
            "organization_name": body.organization_name.strip(),
            "household_id": household.id,
            "sha256_hash": digest,
            "created_at": ts,
        },
    )
    if account and synced:
        account.firestore_synced = True

    profile = CareProfile(
        id=profile_id,
        account_id=account.id if account else None,
        household_id=household.id,
        full_name=body.full_name.strip(),
        email=normalized_email,
        role=body.role,
        organization_name=body.organization_name.strip(),
        phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
        emergency_contact_name=body.emergency_contact_name.strip() if body.emergency_contact_name else None,
        emergency_contact_phone=body.emergency_contact_phone.strip() if body.emergency_contact_phone else None,
        encrypted_care_notes=encrypted_notes,
        sha256_hash=digest,
        fcm_device_token=body.fcm_device_token.strip() if body.fcm_device_token else None,
        firestore_synced=synced,
        firestore_doc_path=doc_path,
        age=body.age,
        blood_group=body.blood_group.strip() if body.blood_group else None,
        allergies=body.allergies.strip() if body.allergies else None,
        medical_conditions=body.medical_conditions.strip() if body.medical_conditions else None,
        share_medical_in_sos=body.share_medical_in_sos,
        created_at=ts,
    )
    db.add(profile)

    audit_actor = actor or db.scalar(
        select(HouseholdMember).where(HouseholdMember.household_id == household.id)
    )
    if audit_actor:
        append_record_book_entry(
            db,
            household.id,
            "profile.saved",
            audit_actor,
            {"profile_id": profile_id, "summary": f"Stored care profile for {profile.full_name} ({profile.role})"},
            ts,
        )

    db.commit()
    db.refresh(profile)

    return ProfileRecordOut(
        id=profile.id,
        full_name=profile.full_name,
        email=profile.email,
        role=account.role if account else profile.role,
        organization_name=profile.organization_name,
        household_id=profile.household_id,
        phone_e164=profile.phone_e164,
        emergency_contact_name=profile.emergency_contact_name,
        emergency_contact_phone=profile.emergency_contact_phone,
        care_notes=body.care_notes.strip(),
        has_credentials=account is not None,
        hash_algorithm=account.hash_algorithm if account else None,
        sha256_hash=profile.sha256_hash,
        fcm_registered=bool(profile.fcm_device_token),
        firestore_synced=profile.firestore_synced,
        firestore_doc_path=profile.firestore_doc_path,
        age=profile.age,
        blood_group=profile.blood_group,
        allergies=profile.allergies,
        medical_conditions=profile.medical_conditions,
        share_medical_in_sos=profile.share_medical_in_sos,
        created_at=profile.created_at,
    )

def list_profiles(db: Session, household_id: str = "home-1") -> list[ProfileRecordOut]:
    rows = db.scalars(
        select(CareProfile)
        .where(CareProfile.household_id == household_id)
        .order_by(CareProfile.created_at.desc())
    ).all()
    accounts = {
        a.id: a
        for a in db.scalars(
            select(UserAccount).where(UserAccount.household_id == household_id)
        ).all()
    }
    out: list[ProfileRecordOut] = []
    for row in rows:
        acct = accounts.get(row.account_id) if row.account_id else None
        out.append(
            ProfileRecordOut(
                id=row.id,
                full_name=row.full_name,
                email=row.email,
                role=row.role,
                organization_name=row.organization_name,
                household_id=row.household_id,
                phone_e164=row.phone_e164,
                emergency_contact_name=row.emergency_contact_name,
                emergency_contact_phone=row.emergency_contact_phone,
                care_notes=decrypt_text(row.encrypted_care_notes),
                has_credentials=acct is not None,
                hash_algorithm=acct.hash_algorithm if acct else None,
                sha256_hash=row.sha256_hash,
                fcm_registered=bool(row.fcm_device_token),
                firestore_synced=row.firestore_synced,
                firestore_doc_path=row.firestore_doc_path,
                age=row.age,
                blood_group=row.blood_group,
                allergies=row.allergies,
                medical_conditions=row.medical_conditions,
                share_medical_in_sos=row.share_medical_in_sos,
                created_at=row.created_at,
            )
        )
    return out

