from uuid import uuid4
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session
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
    LoginRequest,
    ProfileIntakeRequest,
    ProfileRecordOut,
    RegisterRequest,
)
from app.services.care_service import append_record_book_entry, now_in_zone
from app.services.firebase_service import sync_profile_to_firestore


def _to_account_out(account: UserAccount) -> AccountSummaryOut:
    return AccountSummaryOut(
        id=account.id,
        email=account.email,
        full_name=account.full_name,
        role=account.role,  # type: ignore[arg-type]
        organization_name=account.organization_name,
        household_id=account.household_id,
        member_id=account.member_id,
        phone_e164=account.phone_e164,
        preferred_language=account.preferred_language,  # type: ignore[arg-type]
        hash_algorithm=account.hash_algorithm,
        firestore_synced=account.firestore_synced,
        created_at=account.created_at,
    )


def _ensure_default_household(db: Session, org_name: str) -> Household:
    household = db.get(Household, "home-1")
    if household:
        return household
    household = Household(
        id="home-1",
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

    household = _ensure_default_household(db, body.organization_name.strip())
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

    pw_hash, pw_salt = hash_password(body.password)
    account_id = f"acc-{uuid4().hex[:8]}"

    synced, doc_path = sync_profile_to_firestore(
        "user_accounts",
        account_id,
        {
            "id": account_id,
            "email": normalized_email,
            "full_name": body.full_name.strip(),
            "role": body.role,
            "organization_name": body.organization_name.strip(),
            "household_id": household.id,
            "preferred_language": body.preferred_language,
            "has_fcm_token": bool(body.fcm_device_token),
            "created_at": ts,
        },
    )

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
        firebase_uid=None,
        firestore_synced=synced,
        created_at=ts,
    )
    db.add(account)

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

    token = create_session_token(account.id, account.household_id, account.role)
    return AuthResponse(access_token=token, account=_to_account_out(account))


def save_profile_intake(
    db: Session,
    actor: HouseholdMember | None,
    body: ProfileIntakeRequest,
) -> ProfileRecordOut:
    household = _ensure_default_household(db, body.organization_name.strip())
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
        role=profile.role,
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
                created_at=row.created_at,
            )
        )
    return out
