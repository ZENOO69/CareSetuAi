import os
from typing import Any
from sqlalchemy import select, text
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.db.models import (
    CareProfile,
    Household,
    HouseholdMember,
    RecordBookEntry,
    SosAlert,
    TaskRecord,
    UserAccount,
    WellnessEntry,
)
from app.schemas.care import FcmTestOut, FirebaseStatusOut, ServiceCheck

_app_init_attempted = False


def get_initialized_firebase_app():
    global _app_init_attempted
    settings = get_settings()
    if not settings.firebase_project_id and not settings.google_application_credentials:
        return None

    import firebase_admin
    from firebase_admin import credentials

    if firebase_admin._apps:
        return firebase_admin.get_app()

    if _app_init_attempted:
        return None
    _app_init_attempted = True

    cred_path = settings.google_application_credentials.strip()
    options = {"projectId": settings.firebase_project_id} if settings.firebase_project_id else None
    try:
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
        if sync_doc_to_firestore(
            f"households/{household.id}/members/{member.id}",
            {
                "id": member.id,
                "name": member.name,
                "role": member.role,
                "phone_e164": member.phone_e164,
                "active": member.active,
                "created_at": member.created_at,
            },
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
                "kind": task.kind,
                "due_at": task.due_at,
                "owner_id": task.owner_id,
                "status": task.status,
                "version": task.version,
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
