from uuid import uuid4
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.security import compute_sha256_chain
from app.db.models import Household, HouseholdMember, SosAlert
from app.schemas.care import Member, SosAlertOut, SosTriggerRequest
from app.services.care_service import append_record_book_entry, now_in_zone
from app.services.firebase_service import sync_doc_to_firestore


def _dispatch_sos_webhook(payload: dict) -> bool:
    settings = get_settings()
    if not settings.sos_webhook_configured:
        return False
    try:
        with httpx.Client(timeout=8.0) as client:
            response = client.post(settings.sos_webhook_url.strip(), json=payload)
            return 200 <= response.status_code < 300
    except httpx.HTTPError:
        return False


def trigger_sos_alert(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    body: SosTriggerRequest,
) -> SosAlertOut:
    settings = get_settings()
    caregivers = db.scalars(
        select(HouseholdMember).where(
            HouseholdMember.household_id == household.id,
            HouseholdMember.active.is_(True),
            HouseholdMember.phone_e164.is_not(None),
        )
    ).all()

    phone_targets = [c.phone_e164 for c in caregivers if c.phone_e164]
    if body.notify_phone and body.notify_phone.strip():
        phone_targets.append(body.notify_phone.strip())
    if settings.default_emergency_authority_phone.strip():
        phone_targets.append(settings.default_emergency_authority_phone.strip())

    unique_targets = list(dict.fromkeys(phone_targets))
    ts = now_in_zone(household.time_zone)

    if settings.sos_webhook_configured and unique_targets:
        sent = _dispatch_sos_webhook(
            {
                "household_id": household.id,
                "household_name": household.name,
                "triggered_by": actor.name,
                "reason": body.reason,
                "recipients": unique_targets,
                "triggered_at": ts,
            }
        )
        delivery_status = "dispatched_webhook" if sent else "webhook_delivery_failed"
    elif unique_targets:
        delivery_status = "recorded_alert_ready"
    else:
        delivery_status = "recorded_no_phone_targets"

    recipients_summary = ", ".join(unique_targets) if unique_targets else "No phone numbers configured"
    digest = compute_sha256_chain("SOS", body.reason, ts, actor.id, "sos.triggered")

    alert = SosAlert(
        id=f"sos-{uuid4().hex[:8]}",
        household_id=household.id,
        triggered_by_id=actor.id,
        reason=body.reason,
        delivery_status=delivery_status,
        recipients_summary=recipients_summary,
        sha256_hash=digest,
        created_at=ts,
    )
    db.add(alert)
    append_record_book_entry(
        db,
        household.id,
        "sos.triggered",
        actor,
        {
            "sos_id": alert.id,
            "summary": f"SOS triggered by {actor.name}: {body.reason} ({delivery_status})",
        },
        ts,
    )
    db.commit()
    db.refresh(alert)

    # Mirror into real-time EmergencyAlert lifecycle (overlay, siren, voice & backend escalation)
    try:
        from app.schemas.care import EmergencyTriggerRequest
        from app.services import emergency_service

        emergency_service.trigger_emergency(
            db,
            household,
            actor,
            EmergencyTriggerRequest(
                emergency_type="manual_sos",
                reason=body.reason,
                is_simulation=False,
                notify_phone=body.notify_phone,
            ),
        )
    except Exception:
        pass

    sync_doc_to_firestore(
        f"households/{household.id}/sos_alerts/{alert.id}",
        {
            "id": alert.id,
            "triggered_by_id": actor.id,
            "reason": alert.reason,
            "delivery_status": alert.delivery_status,
            "recipients_summary": alert.recipients_summary,
            "sha256_hash": alert.sha256_hash,
            "created_at": alert.created_at,
        },
    )

    return SosAlertOut(
        id=alert.id,
        triggered_by=Member(id=actor.id, name=actor.name),
        reason=alert.reason,
        delivery_status=alert.delivery_status,
        recipients_summary=alert.recipients_summary,
        sha256_hash=alert.sha256_hash,
        created_at=alert.created_at,
    )


def list_sos_alerts(db: Session, household_id: str) -> list[SosAlertOut]:
    alerts = db.scalars(
        select(SosAlert)
        .where(SosAlert.household_id == household_id)
        .order_by(SosAlert.created_at.desc())
    ).all()
    members = {
        m.id: m
        for m in db.scalars(
            select(HouseholdMember).where(HouseholdMember.household_id == household_id)
        ).all()
    }
    return [
        SosAlertOut(
            id=a.id,
            triggered_by=Member(
                id=a.triggered_by_id,
                name=members[a.triggered_by_id].name if a.triggered_by_id in members else "Unknown",
            ),
            reason=a.reason,
            delivery_status=a.delivery_status,
            recipients_summary=a.recipients_summary,
            sha256_hash=a.sha256_hash,
            created_at=a.created_at,
        )
        for a in alerts
    ]
