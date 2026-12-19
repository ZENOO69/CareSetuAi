import os
from typing import Any
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.core.config import get_settings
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


def sync_profile_to_firestore(collection_name: str, doc_id: str, data: dict[str, Any]) -> tuple[bool, str | None]:
    app = get_initialized_firebase_app()
    if not app:
        return False, None
    try:
        from firebase_admin import firestore

        client = firestore.client(app=app)
        client.collection(collection_name).document(doc_id).set(data, merge=True)
        return True, f"{collection_name}/{doc_id}"
    except Exception:
        return False, None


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
            title="CareSetu",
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

    # 1. Local SQL database check
    try:
        db.execute(text("SELECT 1"))
        sql_check = ServiceCheck(connected=True, detail="SQLAlchemy database connected and ready.")
    except Exception as exc:
        sql_check = ServiceCheck(connected=False, detail=f"SQL database error: {exc}")

    # 2. Firebase Admin SDK check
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

    # 3. Firebase Auth check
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

    # 4. Cloud Firestore check
    try:
        from firebase_admin import firestore

        client = firestore.client(app=app)
        list(client.collections())
        firestore_check = ServiceCheck(
            connected=True,
            detail="Cloud Firestore database connected.",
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

    # 5. FCM check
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
