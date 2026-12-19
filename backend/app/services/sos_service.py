from uuid import uuid4
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.security import compute_sha256_chain
from app.db.models import Household, HouseholdMember, SosAlert
from app.schemas.care import Member, SosAlertOut, SosTriggerRequest
from app.services.care_service import append_record_book_entry, now_in_zone


def _send_twilio_sms(to_number: str, message_body: str) -> bool:
    settings = get_settings()
    if not settings.twilio_configured:
        return False
    url = f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json"
    with httpx.Client(timeout=8.0) as client:
        response = client.post(
            url,
            data={
                "From": settings.twilio_from_number,
                "To": to_number,
                "Body": message_body,
            },
            auth=(settings.twilio_account_sid, settings.twilio_auth_token),
        )
        return 200 <= response.status_code < 300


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

    # Deduplicate preserving order
    unique_targets = list(dict.fromkeys(phone_targets))
    ts = now_in_zone(household.time_zone)

    if settings.twilio_configured and unique_targets:
        sms_text = (
            f"CareSetu SOS ALERT ({household.name}): Triggered by {actor.name}. "
            f"Reason: {body.reason}. Please check CareSetu immediately."
        )
        sent_count = sum(1 for num in unique_targets if _send_twilio_sms(num, sms_text))
        delivery_status = f"dispatched_sms ({sent_count}/{len(unique_targets)})"
    elif unique_targets:
        delivery_status = "recorded_provider_unconfigured"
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
