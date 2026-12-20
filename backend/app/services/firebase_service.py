import json
import os
from typing import Any
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from app.core.config import get_settings
from datetime import datetime
from zoneinfo import ZoneInfo
from app.db.models import (
    CareProfile,
    DevicePushToken,
    Household,
    HouseholdMember,
    RecordBookEntry,
    SosAlert,
    TaskRecord,
    UserAccount,
    WellnessEntry,
)
from app.schemas.care import DeviceTokenOut, FcmTestOut, FirebaseStatusOut, ServiceCheck

_app_init_attempted = False

def get_initialized_firebase_app():
    global _app_init_attempted
    settings = get_settings()
    if (
        not settings.firebase_project_id
        and not settings.google_application_credentials
        and not settings.firebase_service_account_json
    ):
        return None

    import firebase_admin
    from firebase_admin import credentials

    if firebase_admin._apps:
        return firebase_admin.get_app()

    if _app_init_attempted:
        return None
    _app_init_attempted = True

    cred_path = settings.google_application_credentials.strip()
    cred_json = settings.firebase_service_account_json.strip()
    options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
    try:
        if cred_json:
            parsed = json.loads(cred_json)
            return firebase_admin.initialize_app(credentials.Certificate(parsed), options=options)
        if cred_path and os.path.exists(cred_path):
            return firebase_admin.initialize_app(credentials.Certificate(cred_path), options=options)
        if settings.firebase_project_id:
            return firebase_admin.initialize_app(options=options)
    except Exception:
        return None
    return None

def sync_doc_to_firestore(doc_path: str, data: dict[str, Any]) -> bool:
    app = get_initialized_firebase_app()
    if not app:
        return False
    try:
        from firebase_admin import firestore

        client = firestore.client(app=app)
        client.document(doc_path).set(data, merge=True)
        return True
    except Exception:
        return False

def delete_doc_from_firestore(doc_path: str) -> bool:
    app = get_initialized_firebase_app()
    if not app:
        return False
    try:
        from firebase_admin import firestore

        client = firestore.client(app=app)
        client.document(doc_path).delete()
        return True
    except Exception:
        return False

def sync_profile_to_firestore(
    collection_name: str, doc_id: str, data: dict[str, Any]
) -> tuple[bool, str | None]:
    path = f"{collection_name}/{doc_id}"
    ok = sync_doc_to_firestore(path, data)
    return (True, path) if ok else (False, None)

def sync_household_to_firestore(db: Session, household_id: str = "home-1") -> dict[str, Any]:
    app = get_initialized_firebase_app()
    if not app:
        return {"synced": False, "documents_written": 0, "detail": "Firebase Admin not configured."}

    household = db.get(Household, household_id)
    if not household:
        return {"synced": False, "documents_written": 0, "detail": "Household not found."}

    written = 0
    if sync_doc_to_firestore(
        f"households/{household.id}",
        {
            "id": household.id,
            "name": household.name,
            "time_zone": household.time_zone,
            "created_at": household.created_at,
        },
    ):
        written += 1

    for member in db.scalars(
        select(HouseholdMember).where(HouseholdMember.household_id == household.id)
    ).all():
        member_payload = {
            "id": member.id,
            "firebase_uid": member.firebase_uid,
            "name": member.name,
            "email": member.email,
            "role": member.role,
            "phone_e164": member.phone_e164,
            "active": member.active,
            "created_at": member.created_at,
        }
        if sync_doc_to_firestore(
            f"households/{household.id}/members/{member.id}",
            member_payload,
        ):
            written += 1
        if member.firebase_uid and sync_doc_to_firestore(
            f"households/{household.id}/members/{member.firebase_uid}",
            member_payload,
        ):
            written += 1

    for task in db.scalars(
        select(TaskRecord).where(TaskRecord.household_id == household.id)
    ).all():
        if sync_doc_to_firestore(
            f"households/{household.id}/tasks/{task.id}",
            {
                "id": task.id,
                "title": task.title,
                "description": task.description,
                "kind": task.kind,
                "priority": task.priority,
                "due_at": task.due_at,
                "owner_id": task.owner_id,
                "created_by_id": task.created_by_id,
                "consumer_id": task.consumer_id,
                "status": task.status,
                "version": task.version,
                "created_at": task.created_at,
                "updated_at": task.updated_at,
                "completed_at": task.completed_at,
            },
        ):
            written += 1

    for entry in db.scalars(
        select(WellnessEntry).where(WellnessEntry.household_id == household.id)
    ).all():
        if sync_doc_to_firestore(
            f"households/{household.id}/wellness/{entry.id}",
            {
                "id": entry.id,
                "author_id": entry.author_id,
                "mood": entry.mood,
                "encrypted_note": entry.encrypted_note,
                "sha256_hash": entry.sha256_hash,
                "recorded_at": entry.recorded_at,
            },
        ):
            written += 1

    for rec in db.scalars(
        select(RecordBookEntry).where(RecordBookEntry.household_id == household.id)
    ).all():
        if sync_doc_to_firestore(
            f"households/{household.id}/record_book/{rec.id}",
            {
                "id": rec.id,
                "seq": rec.seq,
                "event_type": rec.event_type,
                "actor_id": rec.actor_id,
                "actor_name": rec.actor_name,
                "encrypted_payload": rec.encrypted_payload,
                "prev_hash": rec.prev_hash,
                "entry_hash": rec.entry_hash,
                "created_at": rec.created_at,
            },
        ):
            written += 1

    for sos in db.scalars(
        select(SosAlert).where(SosAlert.household_id == household.id)
    ).all():
        if sync_doc_to_firestore(
            f"households/{household.id}/sos_alerts/{sos.id}",
            {
                "id": sos.id,
                "triggered_by_id": sos.triggered_by_id,
                "reason": sos.reason,
                "delivery_status": sos.delivery_status,
                "recipients_summary": sos.recipients_summary,
                "sha256_hash": sos.sha256_hash,
                "created_at": sos.created_at,
            },
        ):
            written += 1

    for acct in db.scalars(
        select(UserAccount).where(UserAccount.household_id == household.id)
    ).all():
        if sync_doc_to_firestore(
            f"user_accounts/{acct.id}",
            {
                "id": acct.id,
                "email": acct.email,
                "full_name": acct.full_name,
                "role": acct.role,
                "organization_name": acct.organization_name,
                "household_id": acct.household_id,
                "preferred_language": acct.preferred_language,
                "created_at": acct.created_at,
            },
        ):
            acct.firestore_synced = True
            written += 1

    for prof in db.scalars(
        select(CareProfile).where(CareProfile.household_id == household.id)
    ).all():
        path = f"care_profiles/{prof.id}"
        if sync_doc_to_firestore(
            path,
            {
                "id": prof.id,
                "full_name": prof.full_name,
                "email": prof.email,
                "role": prof.role,
                "organization_name": prof.organization_name,
                "household_id": prof.household_id,
                "encrypted_care_notes": prof.encrypted_care_notes,
                "sha256_hash": prof.sha256_hash,
                "created_at": prof.created_at,
            },
        ):
            prof.firestore_synced = True
            prof.firestore_doc_path = path
            written += 1

    db.commit()
    return {
        "synced": written > 0,
        "documents_written": written,
        "detail": f"Synced {written} Elder Care AI documents to Cloud Firestore.",
    }

def send_fcm_notification(device_token: str | None, dry_run: bool = True) -> FcmTestOut:
    app = get_initialized_firebase_app()
    if not app:
        return FcmTestOut(
            success=False,
            detail="Firebase Admin credentials are not configured.",
        )
    try:
        from firebase_admin import messaging

        notification = messaging.Notification(
            title="Elder Care AI",
            body="Your care plan has an update.",
        )
        message = (
            messaging.Message(notification=notification, token=device_token.strip())
            if device_token and device_token.strip()
            else messaging.Message(notification=notification, topic="system_probe")
        )
        message_id = messaging.send(message, dry_run=dry_run, app=app)
        return FcmTestOut(
            success=True,
            message_id=message_id,
            detail="FCM dry-run probe succeeded." if dry_run else "FCM notification dispatched.",
        )
    except Exception as exc:
        return FcmTestOut(success=False, detail=str(exc)[:240])

def register_device_token(
    db: Session,
    household_id: str,
    actor: HouseholdMember,
    token: str,
    platform: str = "web",
    member_id: str | None = None,
) -> DeviceTokenOut:
    cleaned = token.strip()
    now_iso = datetime.now(ZoneInfo("Asia/Kolkata")).isoformat(timespec="seconds")
    target_member = member_id or actor.id
    existing = db.scalar(
        select(DevicePushToken).where(
            DevicePushToken.household_id == household_id,
            DevicePushToken.token == cleaned,
        )
    )
    if existing:
        existing.member_id = target_member
        existing.role = actor.role
        existing.platform = platform
        existing.updated_at = now_iso
        db.commit()
        db.refresh(existing)
        row = existing
    else:
        from uuid import uuid4

        row = DevicePushToken(
            id=f"fcm-{uuid4().hex[:8]}",
            household_id=household_id,
            member_id=target_member,
            role=actor.role,
            token=cleaned,
            platform=platform,
            created_at=now_iso,
            updated_at=now_iso,
        )
        db.add(row)
        db.commit()
        db.refresh(row)

    sync_doc_to_firestore(
        f"households/{household_id}/push_tokens/{row.id}",
        {
            "id": row.id,
            "member_id": row.member_id,
            "role": row.role,
            "platform": row.platform,
            "updated_at": row.updated_at,
        },
    )
    return DeviceTokenOut(
        id=row.id,
        household_id=row.household_id,
        member_id=row.member_id,
        role=row.role,
        platform=row.platform,
        token_preview=f"{cleaned[:10]}...{cleaned[-6:]}" if len(cleaned) > 18 else cleaned,
        created_at=row.created_at,
    )

def send_fcm_to_household(
    db: Session,
    household_id: str,
    *,
    title: str,
    body: str,
    data: dict[str, str],
    role_filter: str | None = None,
) -> tuple[int, int, str]:
    app = get_initialized_firebase_app()
    query = select(DevicePushToken).where(DevicePushToken.household_id == household_id)
    if role_filter:
        query = query.where(DevicePushToken.role == role_filter)
    tokens = [row.token for row in db.scalars(query).all() if row.token]

    if not tokens:
        return 0, 0, "No browser/mobile FCM tokens registered in this household yet."
    if not app:
        return 0, len(tokens), "Firebase Admin SDK credentials missing; FCM push could not be sent."

    try:
        from firebase_admin import messaging

        sent = 0
        failed = 0
        for tk in tokens:
            try:
                msg = messaging.Message(
                    notification=messaging.Notification(title=title, body=body),
                    data=data,
                    token=tk,
                    webpush=messaging.WebpushConfig(
                        headers={"Urgency": "high"},
                        notification=messaging.WebpushNotification(
                            title=title,
                            body=body,
                            require_interaction=True,
                            tag=data.get("emergency_id", "eldercare-sos"),
                        ),
                    ),
                )
                messaging.send(msg, app=app)
                sent += 1
            except Exception:
                failed += 1
        return sent, failed, f"FCM push confirmed for {sent}/{len(tokens)} registered device(s)."
    except Exception as exc:
        return 0, len(tokens), f"FCM send error: {str(exc)[:180]}"

def check_firebase_status(db: Session) -> FirebaseStatusOut:
    settings = get_settings()
    project_id = settings.firebase_project_id or None

    try:
        db.execute(text("SELECT 1"))
        sql_check = ServiceCheck(connected=True, detail="SQLAlchemy database connected and ready.")
    except Exception as exc:
        sql_check = ServiceCheck(connected=False, detail=f"SQL database error: {exc}")

    cred_path = settings.google_application_credentials.strip()
    app = get_initialized_firebase_app()
    if not app:
        detail = (
            "Service account JSON file not found."
            if cred_path and not os.path.exists(cred_path)
            else "FIREBASE_PROJECT_ID / GOOGLE_APPLICATION_CREDENTIALS not configured."
        )
        offline_note = "Skipped because Firebase Admin SDK is not initialized."
        return FirebaseStatusOut(
            project_id=project_id,
            admin_sdk=ServiceCheck(connected=False, detail=detail),
            firebase_auth=ServiceCheck(connected=False, detail=offline_note),
            firestore_db=ServiceCheck(connected=False, detail=offline_note),
            fcm_messaging=ServiceCheck(connected=False, detail=offline_note),
            sql_database=sql_check,
        )

    admin_check = ServiceCheck(
        connected=True,
        detail=f"Firebase Admin SDK initialized for project '{project_id or app.project_id}'.",
    )

    try:
        from firebase_admin import auth as fb_auth

        fb_auth.list_users(max_results=1, app=app)
        auth_check = ServiceCheck(connected=True, detail="Firebase Authentication API enabled.")
    except Exception as exc:
        msg = str(exc)
        if "CONFIGURATION_NOT_FOUND" in msg:
            auth_check = ServiceCheck(
                connected=False,
                detail="Firebase Auth not enabled yet in Firebase Console (Email/Password sign-in needs activation).",
                action_url=f"https://console.firebase.google.com/project/{project_id}/authentication",
            )
        else:
            auth_check = ServiceCheck(connected=False, detail=msg[:220])

    try:
        from firebase_admin import firestore

        client = firestore.client(app=app)
        cols = [c.id for c in client.collections()]
        firestore_check = ServiceCheck(
            connected=True,
            detail=f"Cloud Firestore database connected ({len(cols)} root collections).",
        )
    except Exception as exc:
        msg = str(exc)
        if "firestore.googleapis.com" in msg or "SERVICE_DISABLED" in msg or "403" in msg:
            firestore_check = ServiceCheck(
                connected=False,
                detail="Cloud Firestore API is not enabled yet for this project.",
                action_url=f"https://console.developers.google.com/apis/api/firestore.googleapis.com/overview?project={project_id}",
            )
        else:
            firestore_check = ServiceCheck(connected=False, detail=msg[:220])

    fcm_result = send_fcm_notification(device_token=None, dry_run=True)
    fcm_check = ServiceCheck(
        connected=fcm_result.success,
        detail=f"FCM ready ({fcm_result.message_id})" if fcm_result.success else fcm_result.detail,
    )

    return FirebaseStatusOut(
        project_id=project_id,
        admin_sdk=admin_check,
        firebase_auth=auth_check,
        firestore_db=firestore_check,
        fcm_messaging=fcm_check,
        sql_database=sql_check,
    )

