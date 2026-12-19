from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
from email.message import EmailMessage
import json
import secrets
import smtplib
from typing import Any
from urllib.parse import quote_plus
from uuid import uuid4
from zoneinfo import ZoneInfo

from fastapi import HTTPException, WebSocket
import httpx
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import compute_sha256_chain
from app.db.models import CareProfile, EmergencyAlert, Household, HouseholdMember
from app.db.session import SessionLocal
from app.schemas.care import (
    EmergencyActionRequest,
    EmergencyLocationUpdateRequest,
    EmergencyOut,
    EmergencyTriggerRequest,
    ResponderMedicalSummary,
)
from app.services import care_service
from app.services.firebase_service import send_fcm_to_household, sync_doc_to_firestore
from app.services.time_service import get_india_now

STAGE_2_DELAY_SECONDS = 30.0
STAGE_3_DELAY_SECONDS = 60.0
STAGE_4_DELAY_SECONDS = 120.0
INCIDENT_EXPIRY_HOURS = 4

_main_loop: asyncio.AbstractEventLoop | None = None
_active_escalation_tasks: dict[str, asyncio.Task[Any]] = {}

def set_main_event_loop(loop: asyncio.AbstractEventLoop | None) -> None:
    global _main_loop
    _main_loop = loop

class EmergencyConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}

    async def connect(self, household_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections.setdefault(household_id, set()).add(websocket)

    def disconnect(self, household_id: str, websocket: WebSocket) -> None:
        bucket = self._connections.get(household_id)
        if not bucket:
            return
        bucket.discard(websocket)
        if not bucket:
            self._connections.pop(household_id, None)

    async def broadcast(self, household_id: str, payload: dict[str, Any]) -> None:
        bucket = list(self._connections.get(household_id, set()))
        if not bucket:
            return
        raw = json.dumps(payload)
        dead: list[WebSocket] = []
        for ws in bucket:
            try:
                await ws.send_text(raw)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(household_id, ws)

emergency_ws_manager = EmergencyConnectionManager()

def _schedule_coro(coro: Any) -> None:
    if _main_loop and _main_loop.is_running():
        asyncio.run_coroutine_threadsafe(coro, _main_loop)
    else:
        try:
            coro.close()
        except Exception:
            pass

def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        dt = datetime.fromisoformat(ts)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=ZoneInfo("Asia/Kolkata"))
        return dt
    except Exception:
        return None

def _parse_log(raw: str) -> list[str]:
    try:
        data = json.loads(raw)
        if isinstance(data, list):
            return [str(x) for x in data]
    except Exception:
        pass
    return []

def _parse_json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        data = json.loads(raw)
        if isinstance(data, list):
            return [str(x) for x in data]
    except Exception:
        pass
    return []

def _parse_json_dict(raw: str | None) -> dict[str, str]:
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        if isinstance(data, dict):
            return {str(k): str(v) for k, v in data.items()}
    except Exception:
        pass
    return {}

def _build_tracking_url(emergency_id: str, tracking_token: str | None) -> str | None:
    if not tracking_token:
        return None
    settings = get_settings()
    base = (settings.public_frontend_url or "").strip().rstrip("/")
    path = f"/emergencies?incident={quote_plus(emergency_id)}&track={quote_plus(tracking_token)}"
    return f"{base}{path}" if base else path

def _build_maps_urls(
    lat: float | None,
    lng: float | None,
    loc_label: str,
) -> tuple[str, str | None]:
    if lat is not None and lng is not None:
        search_url = f"https://www.google.com/maps/search/?api=1&query={lat:.6f},{lng:.6f}"
        nav_url = f"https://www.google.com/maps/dir/?api=1&destination={lat:.6f},{lng:.6f}"
        return search_url, nav_url
    fallback = f"https://www.google.com/maps/search/?api=1&query={quote_plus(loc_label)}"
    return fallback, None

def _load_responder_medical(db: Session | None, household_id: str, elder_name: str, fallback_phone: str | None) -> ResponderMedicalSummary | None:
    if db is None:
        return None
    profile = db.scalar(
        select(CareProfile)
        .where(
            CareProfile.household_id == household_id,
            CareProfile.share_medical_in_sos.is_(True),
        )
        .order_by(CareProfile.created_at.desc())
        .limit(1)
    )
    if not profile:
        return ResponderMedicalSummary(
            elder_name=elder_name,
            emergency_contact=fallback_phone,
            consent_approved=False,
        )
    return ResponderMedicalSummary(
        elder_name=elder_name,
        age=profile.age,
        blood_group=profile.blood_group,
        allergies=profile.allergies,
        medical_conditions=profile.medical_conditions,
        emergency_contact=profile.emergency_contact_phone or fallback_phone,
        consent_approved=True,
    )

def _serialize_emergency(row: EmergencyAlert, db: Session | None = None) -> EmergencyOut:
    navigation_url = (
        f"https://www.google.com/maps/dir/?api=1&destination={row.latitude:.6f},{row.longitude:.6f}"
        if row.latitude is not None and row.longitude is not None
        else None
    )
    is_live = row.status in ("ACTIVE", "ACKNOWLEDGED", "HELP_ON_THE_WAY")
    return EmergencyOut(
        id=row.id,
        household_id=row.household_id,
        elderly_person_id=row.elderly_person_id,
        elderly_person_name=row.elderly_person_name,
        elderly_photo_url=row.elderly_photo_url,
        triggered_by_id=row.triggered_by_id,
        triggered_by_name=row.triggered_by_name,
        emergency_type=row.emergency_type,
        severity=row.severity or "critical",
        is_simulation=row.is_simulation,
        reason=row.reason,
        location_label=row.location_label,
        latitude=row.latitude,
        longitude=row.longitude,
        accuracy=row.accuracy,
        speed=row.speed,
        heading=row.heading,
        address=row.address,
        location_status=row.location_status or ("LIVE" if row.latitude is not None else "FETCHING"),
        location_timestamp=row.location_timestamp,
        location_sharing_active=bool(row.location_sharing_active and is_live),
        maps_url=row.maps_url,
        navigation_url=navigation_url,
        tracking_url=_build_tracking_url(row.id, row.tracking_token) if is_live else None,
        emergency_contact_phone=row.emergency_contact_phone,
        status=row.status,
        assigned_caregivers=_parse_json_list(getattr(row, "assigned_caregivers", "[]")),
        notification_status=_parse_json_dict(getattr(row, "notification_status", "{}")),
        escalation_stage=row.escalation_stage,
        escalation_log=_parse_log(row.escalation_log),
        silenced_at=row.silenced_at,
        acknowledged_by_id=row.acknowledged_by_id,
        acknowledged_by_name=row.acknowledged_by_name,
        acknowledged_at=row.acknowledged_at,
        response_time_seconds=row.response_time_seconds,
        responding_by_id=getattr(row, "responding_by_id", None),
        responding_by_name=getattr(row, "responding_by_name", None),
        responding_at=getattr(row, "responding_at", None),
        resolved_by_name=row.resolved_by_name,
        resolved_at=row.resolved_at,
        resolution_time_seconds=row.resolution_time_seconds,
        cancelled_by_name=getattr(row, "cancelled_by_name", None),
        cancelled_at=getattr(row, "cancelled_at", None),
        expires_at=getattr(row, "expires_at", None),
        updated_at=getattr(row, "updated_at", None) or row.created_at,
        responder_medical=_load_responder_medical(db, row.household_id, row.elderly_person_name, row.emergency_contact_phone),
        sha256_hash=row.sha256_hash,
        created_at=row.created_at,
    )

def _sync_emergency_firestore(out: EmergencyOut) -> None:
    payload = out.model_dump()
    sync_doc_to_firestore(f"households/{out.household_id}/emergencies/{out.id}", payload)
    if out.status in ("ACTIVE", "ACKNOWLEDGED", "HELP_ON_THE_WAY"):
        sync_doc_to_firestore(f"households/{out.household_id}/meta/active_emergency", payload)
    else:
        sync_doc_to_firestore(
            f"households/{out.household_id}/meta/active_emergency",
            {"id": None, "status": out.status, "last_resolved_id": out.id},
        )

def _broadcast_household(household_id: str, event_name: str, payload: dict[str, Any]) -> None:
    _schedule_coro(
        emergency_ws_manager.broadcast(
            household_id,
            {"event": event_name, **payload},
        )
    )

def _broadcast_out(event_name: str, out: EmergencyOut) -> None:
    _broadcast_household(out.household_id, event_name, {"emergency": out.model_dump()})

def _build_initial_notification_text(
    ts_clock: str,
    location_status: str,
    tracking_url: str | None,
) -> str:
    loc_text = "Available" if location_status == "LIVE" else "Pending"
    link_text = tracking_url or "/emergencies"
    return (
        "EMERGENCY SOS - ELDER CARE AI\n"
        "An emergency alert has been generated.\n"
        f"Time: {ts_clock}\n"
        f"Location status: {loc_text}\n"
        "Emergency status: ACTIVE\n"
        f"Open secure live tracking: {link_text}\n"
        "Please respond immediately."
    )

def _send_email_notification(recipients: list[str], subject: str, body_text: str) -> str:
    settings = get_settings()
    if not settings.smtp_configured or not recipients:
        return "skipped_unconfigured"
    try:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.smtp_from_email.strip()
        msg["To"] = ", ".join(recipients[:6])
        msg.set_content(body_text)
        with smtplib.SMTP(settings.smtp_host.strip(), settings.smtp_port, timeout=8) as server:
            server.starttls()
            if settings.smtp_user.strip() and settings.smtp_password.strip():
                server.login(settings.smtp_user.strip(), settings.smtp_password.strip())
            server.send_message(msg)
        return "sent"
    except Exception:
        return "failed"

def _send_single_initial_twilio_sms(
    targets: list[str],
    body_text: str,
) -> str:
    settings = get_settings()
    if not settings.twilio_configured or not targets:
        return "skipped_unconfigured"
    sid = settings.twilio_account_sid.strip()
    token = settings.twilio_auth_token.strip()
    from_num = settings.twilio_from_number.strip()
    sent = 0
    failed = 0
    try:
        with httpx.Client(timeout=8.0, auth=(sid, token)) as client:
            for phone in targets[:4]:
                try:
                    resp = client.post(
                        f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                        data={"From": from_num, "To": phone, "Body": body_text},
                    )
                    if 200 <= resp.status_code < 300:
                        sent += 1
                    else:
                        failed += 1
                except Exception:
                    failed += 1
    except Exception:
        return "failed"
    if sent > 0 and failed == 0:
        return f"sent:{sent}"
    if sent > 0:
        return f"partial:{sent}/{sent + failed}"
    return "failed"

async def _send_twilio_alerts(
    targets: list[str],
    elder_name: str,
    reason: str,
    maps_url: str | None,
) -> tuple[list[str], str]:
    settings = get_settings()
    if not settings.twilio_configured or not targets:
        return [
            "Stage 3 (60s): Twilio SMS/Voice skipped — configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER for real phone alerts."
        ], "skipped_unconfigured"

    sid = settings.twilio_account_sid.strip()
    token = settings.twilio_auth_token.strip()
    from_num = settings.twilio_from_number.strip()
    msg_body = (
        f"EMERGENCY SOS - ELDER CARE AI: {elder_name} needs immediate assistance ({reason}). "
        + (f"Location: {maps_url}" if maps_url else "Open dashboard now.")
    )
    twiml = (
        "<Response><Say voice='alice' language='en-IN'>"
        f"Emergency! Emergency! {elder_name} needs immediate assistance. Reason: {reason}. Please check Elder Care A I immediately."
        "</Say></Response>"
    )

    logs: list[str] = []
    sent_ok = 0
    async with httpx.AsyncClient(timeout=10.0, auth=(sid, token)) as client:
        for phone in targets[:4]:
            try:
                sms_resp = await client.post(
                    f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                    data={"From": from_num, "To": phone, "Body": msg_body},
                )
                if 200 <= sms_resp.status_code < 300:
                    sent_ok += 1
                    logs.append(f"Stage 3 (60s): Confirmed fallback SMS sent to {phone}.")
                else:
                    logs.append(f"Stage 3 (60s): Fallback SMS to {phone} failed ({sms_resp.status_code}).")
            except Exception as exc:
                logs.append(f"Stage 3 (60s): Fallback SMS error for {phone}: {str(exc)[:80]}")

            try:
                call_resp = await client.post(
                    f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Calls.json",
                    data={"From": from_num, "To": phone, "Twiml": twiml},
                )
                if 200 <= call_resp.status_code < 300:
                    sent_ok += 1
                    logs.append(f"Stage 3 (60s): Confirmed emergency call placed to {phone}.")
                else:
                    logs.append(f"Stage 3 (60s): Emergency call to {phone} failed ({call_resp.status_code}).")
            except Exception as exc:
                logs.append(f"Stage 3 (60s): Call error for {phone}: {str(exc)[:80]}")
    return logs, ("sent" if sent_ok > 0 else "failed")

def _is_expired(expires_at: str | None, now_dt: datetime) -> bool:
    exp_dt = _parse_iso(expires_at)
    return bool(exp_dt and exp_dt <= now_dt)

def _remaining_delay_seconds(created_at: str | None, target_delay_seconds: float, now_dt: datetime) -> float:
    created_dt = _parse_iso(created_at)
    if not created_dt:
        return target_delay_seconds
    return max(0.0, target_delay_seconds - (now_dt - created_dt).total_seconds())

async def _commit_and_broadcast_stage(
    db: Session,
    row: EmergencyAlert,
    stage: int,
    ts_iso: str,
    notif: dict[str, str],
    logs: list[str],
) -> None:
    row.escalation_stage = stage
    row.updated_at = ts_iso
    row.notification_status = json.dumps(notif)
    row.escalation_log = json.dumps(logs)
    db.commit()
    db.refresh(row)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    await emergency_ws_manager.broadcast(
        row.household_id,
        {"event": "emergency.escalated", "emergency": out.model_dump()},
    )

def _load_stage_context(emergency_id: str, target_stage: int) -> tuple[bool, float, str | None]:
    now_dt, _ = get_india_now(sync_google=False)
    with SessionLocal() as db:
        row = db.get(EmergencyAlert, emergency_id)
        if not row or row.status != "ACTIVE" or _is_expired(row.expires_at, now_dt):
            return False, 0.0, None
        if (row.escalation_stage or 1) >= target_stage:
            return True, 0.0, row.created_at
        return True, -1.0, row.created_at

async def _run_escalation_loop(emergency_id: str) -> None:
    stage_schedule = (
        (2, STAGE_2_DELAY_SECONDS, "stage2_backup"),
        (3, STAGE_3_DELAY_SECONDS, "stage3_fallback"),
        (4, STAGE_4_DELAY_SECONDS, "stage4_contacts"),
    )
    try:
        for stage, delay_seconds, notif_key in stage_schedule:
            now_dt, _ = get_india_now(sync_google=False)
            with SessionLocal() as db:
                row = db.get(EmergencyAlert, emergency_id)
                if not row or row.status != "ACTIVE" or _is_expired(row.expires_at, now_dt):
                    return
                notif_existing = _parse_json_dict(row.notification_status)
                if (row.escalation_stage or 1) >= stage or notif_key in notif_existing:
                    continue
                wait_seconds = _remaining_delay_seconds(row.created_at, delay_seconds, now_dt)

            if wait_seconds > 0:
                await asyncio.sleep(wait_seconds)

            with SessionLocal() as db:
                row = db.get(EmergencyAlert, emergency_id)
                now_dt, _ = get_india_now(sync_google=False)
                if not row or row.status != "ACTIVE" or _is_expired(row.expires_at, now_dt):
                    return
                notif = _parse_json_dict(row.notification_status)
                if (row.escalation_stage or 1) >= stage or notif_key in notif:
                    continue

                logs = _parse_log(row.escalation_log)
                ts_iso = now_dt.isoformat(timespec="seconds")
                ts_str = now_dt.strftime("%I:%M:%S %p IST")

                if stage == 2:
                    caregivers = db.scalars(
                        select(HouseholdMember).where(
                            HouseholdMember.household_id == row.household_id,
                            HouseholdMember.role == "caregiver",
                            HouseholdMember.active.is_(True),
                        )
                    ).all()
                    secondary_names = ", ".join(c.name for c in caregivers[1:]) or "all backup caregivers"
                    if row.is_simulation:
                        logs.append(f"[{ts_str}] Stage 2 (30s) [Simulation]: Secondary alert preview for {secondary_names}.")
                        notif[notif_key] = "simulation"
                    else:
                        sent, _, fcm_note = send_fcm_to_household(
                            db,
                            row.household_id,
                            title=f"URGENT ESCALATION: {row.elderly_person_name}",
                            body=f"Unacknowledged emergency ({row.reason}). Backup caregivers alerted.",
                            data={"emergency_id": row.id, "type": row.emergency_type, "stage": "2"},
                        )
                        logs.append(f"[{ts_str}] Stage 2 (30s): Backup caregivers alerted ({secondary_names}); {fcm_note}")
                        notif[notif_key] = f"sent:{sent}" if sent > 0 else "realtime_ws"
                elif stage == 3:
                    caregivers = db.scalars(
                        select(HouseholdMember).where(
                            HouseholdMember.household_id == row.household_id,
                            HouseholdMember.active.is_(True),
                            HouseholdMember.phone_e164.is_not(None),
                        )
                    ).all()
                    targets = [c.phone_e164 for c in caregivers if c.phone_e164]
                    if row.emergency_contact_phone:
                        targets.append(row.emergency_contact_phone)
                    targets = list(dict.fromkeys(targets))
                    if row.is_simulation:
                        logs.append(
                            f"[{ts_str}] Stage 3 (60s) [Simulation]: Fallback SMS & voice call preview only — no real SMS/calls sent."
                        )
                        notif[notif_key] = "simulation"
                    else:
                        twilio_logs, tw_status = await _send_twilio_alerts(
                            targets, row.elderly_person_name, row.reason, row.maps_url
                        )
                        logs.extend(f"[{ts_str}] {entry}" for entry in twilio_logs)
                        notif[notif_key] = tw_status
                        settings = get_settings()
                        if settings.sos_webhook_configured:
                            try:
                                async with httpx.AsyncClient(timeout=8.0) as client:
                                    wh = await client.post(
                                        settings.sos_webhook_url.strip(),
                                        json={
                                            "emergency_id": row.id,
                                            "household_id": row.household_id,
                                            "elder_name": row.elderly_person_name,
                                            "reason": row.reason,
                                            "maps_url": row.maps_url,
                                            "stage": 3,
                                        },
                                    )
                                    logs.append(f"[{ts_str}] Stage 3 Webhook HTTP {wh.status_code}.")
                                    notif["webhook"] = f"http_{wh.status_code}"
                            except Exception as exc:
                                logs.append(f"[{ts_str}] Stage 3 Webhook failed: {str(exc)[:80]}")
                                notif["webhook"] = "failed"
                else:
                    if row.is_simulation:
                        logs.append(
                            f"[{ts_str}] Stage 4 (120s) [Simulation]: All authorized contacts escalated; direct 112 calling surfaced."
                        )
                        notif[notif_key] = "simulation"
                    else:
                        logs.append(
                            f"[{ts_str}] Stage 4 (120s): Escalated to all remaining authorized emergency contacts; direct Call 112 action prioritized."
                        )
                        notif[notif_key] = "escalated"

                await _commit_and_broadcast_stage(db, row, stage, ts_iso, notif, logs)
    except asyncio.CancelledError:
        return
    finally:
        _active_escalation_tasks.pop(emergency_id, None)

def _start_escalation(emergency_id: str) -> None:
    if emergency_id in _active_escalation_tasks:
        return
    if _main_loop and _main_loop.is_running():
        async def _spawn() -> None:
            if emergency_id not in _active_escalation_tasks:
                _active_escalation_tasks[emergency_id] = asyncio.create_task(_run_escalation_loop(emergency_id))

        asyncio.run_coroutine_threadsafe(_spawn(), _main_loop)

def _cancel_escalation(emergency_id: str) -> None:
    task = _active_escalation_tasks.pop(emergency_id, None)
    if task and not task.done():
        if _main_loop and _main_loop.is_running():
            _main_loop.call_soon_threadsafe(task.cancel)
        else:
            task.cancel()

def restore_active_escalations() -> None:
    now_dt, _ = get_india_now(sync_google=False)
    expired_updated = False
    with SessionLocal() as db:
        rows = db.scalars(select(EmergencyAlert).where(EmergencyAlert.status == "ACTIVE")).all()
        for row in rows:
            if _is_expired(row.expires_at, now_dt):
                if row.location_sharing_active or row.location_status != "STOPPED":
                    row.location_sharing_active = False
                    row.location_status = "STOPPED"
                    row.updated_at = now_dt.isoformat(timespec="seconds")
                    expired_updated = True
                continue
            if (row.escalation_stage or 1) < 4:
                _start_escalation(row.id)
        if expired_updated:
            db.commit()

def shutdown_all_escalations() -> None:
    for eid in list(_active_escalation_tasks.keys()):
        _cancel_escalation(eid)

def trigger_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    body: EmergencyTriggerRequest,
) -> EmergencyOut:
    settings = get_settings()
    elder = (
        db.get(HouseholdMember, body.elderly_person_id)
        if body.elderly_person_id
        else None
    )
    if not elder or elder.household_id != household.id:
        elder = db.scalar(
            select(HouseholdMember)
            .where(
                HouseholdMember.household_id == household.id,
                HouseholdMember.role == "older_adult",
                HouseholdMember.active.is_(True),
            )
            .order_by(HouseholdMember.created_at.desc())
            .limit(1)
        )
    elder_id = elder.id if elder else actor.id
    elder_name = elder.name if elder else actor.name

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    if not body.is_simulation:
        existing_active = db.scalar(
            select(EmergencyAlert)
            .where(
                EmergencyAlert.household_id == household.id,
                EmergencyAlert.elderly_person_id == elder_id,
                EmergencyAlert.is_simulation.is_(False),
                EmergencyAlert.status.in_(("ACTIVE", "ACKNOWLEDGED", "HELP_ON_THE_WAY")),
            )
            .order_by(EmergencyAlert.created_at.desc())
            .limit(1)
        )
        if existing_active:
            exp_dt = _parse_iso(getattr(existing_active, "expires_at", None))
            if not exp_dt or exp_dt > now_dt:
                return _serialize_emergency(existing_active, db)

    caregivers = db.scalars(
        select(HouseholdMember)
        .where(
            HouseholdMember.household_id == household.id,
            HouseholdMember.role == "caregiver",
            HouseholdMember.active.is_(True),
        )
        .order_by(HouseholdMember.created_at.asc())
    ).all()

    phone_candidate = (
        (body.notify_phone or "").strip()
        or (caregivers[0].phone_e164 if caregivers and caregivers[0].phone_e164 else "")
        or (elder.phone_e164 if elder and elder.phone_e164 else "")
        or settings.default_emergency_authority_phone.strip()
        or None
    )

    lat = body.latitude
    lng = body.longitude
    loc_label = (
        (body.address or "").strip()
        or (body.location_label or "").strip()
        or household.address_label
        or "Location pending GPS permission"
    )
    if body.location_status:
        loc_status = body.location_status
    elif lat is not None and lng is not None:
        loc_status = "LIVE"
    elif not body.location_consent:
        loc_status = "STOPPED"
    else:
        loc_status = "FETCHING"

    maps_url, _ = _build_maps_urls(lat, lng, loc_label)
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    expires_iso = (now_dt + timedelta(hours=INCIDENT_EXPIRY_HOURS)).isoformat(timespec="seconds")
    emergency_id = f"emg-{uuid4().hex[:10]}"
    tracking_token = secrets.token_urlsafe(24)
    tracking_url = _build_tracking_url(emergency_id, tracking_token)

    primary_names = caregivers[0].name if caregivers else "Primary caregiver"
    assigned_names = [c.name for c in caregivers] or [primary_names]
    phone_targets = list(
        dict.fromkeys(
            [p for p in [phone_candidate, *(c.phone_e164 for c in caregivers if c.phone_e164)] if p]
        )
    )

    if body.is_simulation:
        notification_status = {
            "websocket": "dispatched",
            "fcm": "simulation",
            "twilio_sms": "simulation",
            "email": "simulation",
        }
        stage1_log = [
            f"[{ts_clock}] [SIMULATION] Stage 1 (0s): Alert active on caregiver screens for {primary_names}. Real SMS/calls disabled."
        ]
    else:
        sent_fcm, _, fcm_note = send_fcm_to_household(
            db,
            household.id,
            title=f"EMERGENCY SOS - ELDER CARE AI: {elder_name}",
            body=f"{body.reason} · Time: {ts_clock}",
            data={
                "emergency_id": emergency_id,
                "type": body.emergency_type,
                "elder_name": elder_name,
                "tracking_url": tracking_url or "",
            },
        )
        initial_msg = _build_initial_notification_text(ts_clock, loc_status, tracking_url)
        sms_status = _send_single_initial_twilio_sms(phone_targets, initial_msg)
        from app.db.models import UserAccount

        care_emails = [
            acct.email
            for acct in db.scalars(
                select(UserAccount).where(
                    UserAccount.household_id == household.id,
                    UserAccount.role.in_(("caregiver", "coordinator")),
                )
            ).all()
            if acct.email
        ]
        email_status = _send_email_notification(
            care_emails,
            f"EMERGENCY SOS - ELDER CARE AI ({elder_name})",
            initial_msg,
        )
        notification_status = {
            "websocket": "dispatched",
            "fcm": f"sent:{sent_fcm}" if sent_fcm > 0 else "unregistered_or_skipped",
            "twilio_sms": sms_status,
            "email": email_status,
        }
        stage1_log = [
            f"[{ts_clock}] Stage 1 (0s): Primary caregiver ({primary_names}) & contacts alerted immediately. {fcm_note} Initial SMS: {sms_status}."
        ]

    digest = compute_sha256_chain(
        "EMERGENCY",
        f"{body.emergency_type}|{body.reason}|{loc_label}|{body.is_simulation}",
        ts_iso,
        actor.id,
        "emergency.triggered",
    )

    row = EmergencyAlert(
        id=emergency_id,
        household_id=household.id,
        elderly_person_id=elder_id,
        elderly_person_name=elder_name,
        elderly_photo_url=body.elderly_photo_url,
        triggered_by_id=actor.id,
        triggered_by_name=actor.name,
        emergency_type=body.emergency_type,
        severity=body.severity,
        is_simulation=body.is_simulation,
        reason=body.reason.strip(),
        location_label=loc_label,
        latitude=lat,
        longitude=lng,
        accuracy=body.accuracy,
        speed=body.speed,
        heading=body.heading,
        address=body.address.strip() if body.address else None,
        location_status=loc_status,
        location_timestamp=body.location_timestamp or (ts_iso if lat is not None and lng is not None else None),
        location_sharing_active=bool(body.location_consent),
        maps_url=maps_url,
        emergency_contact_phone=phone_candidate,
        status="ACTIVE",
        assigned_caregivers=json.dumps(assigned_names),
        notification_status=json.dumps(notification_status),
        escalation_stage=1,
        escalation_log=json.dumps(stage1_log),
        tracking_token=tracking_token,
        expires_at=expires_iso,
        updated_at=ts_iso,
        sha256_hash=digest,
        created_at=ts_iso,
    )
    db.add(row)
    care_service.append_record_book_entry(
        db,
        household.id,
        "emergency.simulated" if body.is_simulation else "emergency.triggered",
        actor,
        {
            "emergency_id": row.id,
            "summary": (
                f"{'[SIMULATION] ' if body.is_simulation else ''}Emergency ({body.emergency_type}) "
                f"for {elder_name}: {body.reason}"
            ),
        },
        ts_iso,
    )
    db.commit()
    db.refresh(row)

    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.created", out)
    _start_escalation(row.id)
    return out

def list_emergencies(db: Session, household_id: str, active_only: bool = False) -> list[EmergencyOut]:
    query = select(EmergencyAlert).where(EmergencyAlert.household_id == household_id)
    if active_only:
        query = query.where(EmergencyAlert.status.in_(("ACTIVE", "ACKNOWLEDGED", "HELP_ON_THE_WAY")))
    rows = db.scalars(query.order_by(EmergencyAlert.created_at.desc())).all()
    return [_serialize_emergency(r, db) for r in rows]

def _get_household_emergency(db: Session, household_id: str, emergency_id: str) -> EmergencyAlert:
    row = db.scalar(
        select(EmergencyAlert).where(
            EmergencyAlert.id == emergency_id,
            EmergencyAlert.household_id == household_id,
        )
    )
    if not row:
        raise HTTPException(status_code=404, detail="Emergency alert not found in this household.")
    return row

def get_emergency_by_id(
    db: Session,
    emergency_id: str,
    *,
    actor: HouseholdMember | None = None,
    tracking_token: str | None = None,
) -> EmergencyOut:
    row = db.get(EmergencyAlert, emergency_id)
    if not row:
        raise HTTPException(status_code=404, detail="Emergency alert not found.")
    if actor and actor.household_id == row.household_id and actor.active:
        return _serialize_emergency(row, db)
    if tracking_token and row.tracking_token and secrets.compare_digest(tracking_token.strip(), row.tracking_token):
        if row.status in ("RESOLVED", "CANCELLED"):
            raise HTTPException(status_code=410, detail="Tracking link expired because the emergency has ended.")
        exp_dt = _parse_iso(row.expires_at)
        now_dt, _ = get_india_now(sync_google=False)
        if exp_dt and exp_dt <= now_dt:
            raise HTTPException(status_code=410, detail="Emergency tracking session has expired.")
        return _serialize_emergency(row, db)
    raise HTTPException(status_code=403, detail="Unauthorized access to emergency location or details.")

def update_emergency_location(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
    body: EmergencyLocationUpdateRequest,
) -> EmergencyOut:
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status in ("RESOLVED", "CANCELLED"):
        raise HTTPException(status_code=409, detail="Cannot update location after emergency has ended.")
    if not row.location_sharing_active:
        raise HTTPException(status_code=409, detail="Live location sharing was stopped for this emergency.")

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    exp_dt = _parse_iso(row.expires_at)
    if exp_dt and exp_dt <= now_dt:
        row.location_sharing_active = False
        row.location_status = "STOPPED"
        db.commit()
        raise HTTPException(status_code=410, detail="Emergency tracking session expired.")

    if (
        actor.role == "caregiver"
        and not row.is_simulation
        and row.elderly_person_id != actor.id
        and row.triggered_by_id == row.elderly_person_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Only the elderly member's source device may update their live SOS coordinates.",
        )

    ts_iso = now_dt.isoformat(timespec="seconds")
    incoming_ts = body.location_timestamp or ts_iso
    if row.location_timestamp and body.location_timestamp:
        existing_dt = _parse_iso(row.location_timestamp)
        incoming_dt = _parse_iso(body.location_timestamp)
        if existing_dt and incoming_dt and incoming_dt <= existing_dt:
            raise HTTPException(status_code=409, detail="Ignoring older location update.")

    if body.latitude is not None and body.longitude is not None:
        row.latitude = body.latitude
        row.longitude = body.longitude
        row.location_label = (
            (body.address or "").strip()
            or f"GPS ({body.latitude:.4f}, {body.longitude:.4f})"
        )
        maps_url, _ = _build_maps_urls(row.latitude, row.longitude, row.location_label)
        row.maps_url = maps_url
        if body.accuracy is not None:
            row.accuracy = body.accuracy
        if body.speed is not None:
            row.speed = body.speed
        if body.heading is not None:
            row.heading = body.heading
        if body.address is not None:
            row.address = body.address.strip() or None
        row.location_timestamp = incoming_ts

    row.location_status = body.location_status
    row.updated_at = ts_iso
    db.commit()
    db.refresh(row)

    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.location", out)
    return out

def stop_location_sharing(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
) -> EmergencyOut:
    row = _get_household_emergency(db, household.id, emergency_id)
    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    logs = _parse_log(row.escalation_log)
    logs.append(f"[{ts_clock}] Live GPS sharing stopped by {actor.name}.")
    row.location_sharing_active = False
    row.location_status = "STOPPED"
    row.tracking_token = None
    row.updated_at = ts_iso
    row.escalation_log = json.dumps(logs)
    db.commit()
    db.refresh(row)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.location_stopped", out)
    return out

def silence_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
) -> EmergencyOut:
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status in ("RESOLVED", "CANCELLED"):
        raise HTTPException(status_code=409, detail="Emergency has already ended.")
    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    logs = _parse_log(row.escalation_log)
    logs.append(f"[{ts_clock}] Alarm silenced locally by {actor.name} (emergency status remains {row.status}).")
    row.silenced_at = ts_iso
    row.updated_at = ts_iso
    row.escalation_log = json.dumps(logs)
    db.commit()
    db.refresh(row)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.silenced", out)
    return out

def acknowledge_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
) -> EmergencyOut:
    if actor.role != "caregiver":
        raise HTTPException(status_code=403, detail="Only a caregiver may acknowledge an emergency.")
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status in ("RESOLVED", "CANCELLED"):
        raise HTTPException(status_code=409, detail="Emergency has already ended.")
    if row.status == "ACKNOWLEDGED":
        return _serialize_emergency(row, db)

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    created_dt = _parse_iso(row.created_at)
    response_secs = max(0, int((now_dt - created_dt).total_seconds())) if created_dt else 0

    logs = _parse_log(row.escalation_log)
    note_suffix = f" ({body.note})" if body and body.note else ""
    logs.append(f"[{ts_clock}] Acknowledged by {actor.name} after {response_secs}s{note_suffix}.")

    row.status = "ACKNOWLEDGED"
    row.acknowledged_by_id = actor.id
    row.acknowledged_by_name = actor.name
    row.acknowledged_at = ts_iso
    row.response_time_seconds = response_secs
    row.updated_at = ts_iso
    row.escalation_log = json.dumps(logs)

    care_service.append_record_book_entry(
        db,
        household.id,
        "emergency.acknowledged",
        actor,
        {
            "emergency_id": row.id,
            "summary": f"{actor.name} acknowledged emergency {row.id} ({row.elderly_person_name}) in {response_secs}s",
        },
        ts_iso,
    )
    db.commit()
    db.refresh(row)
    _cancel_escalation(row.id)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.acknowledged", out)
    return out

def respond_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
) -> EmergencyOut:
    if actor.role != "caregiver":
        raise HTTPException(status_code=403, detail="Only a caregiver may mark help on the way.")
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status in ("RESOLVED", "CANCELLED"):
        raise HTTPException(status_code=409, detail="Emergency has already ended.")

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    created_dt = _parse_iso(row.created_at)
    response_secs = max(0, int((now_dt - created_dt).total_seconds())) if created_dt else 0

    if not row.acknowledged_by_id:
        row.acknowledged_by_id = actor.id
        row.acknowledged_by_name = actor.name
        row.acknowledged_at = ts_iso
        row.response_time_seconds = response_secs

    logs = _parse_log(row.escalation_log)
    note_suffix = f" ({body.note})" if body and body.note else ""
    logs.append(f"[{ts_clock}] Help On The Way — {actor.name} is responding{note_suffix}.")

    row.status = "HELP_ON_THE_WAY"
    row.responding_by_id = actor.id
    row.responding_by_name = actor.name
    row.responding_at = ts_iso
    row.updated_at = ts_iso
    row.escalation_log = json.dumps(logs)

    care_service.append_record_book_entry(
        db,
        household.id,
        "emergency.responding",
        actor,
        {
            "emergency_id": row.id,
            "summary": f"{actor.name} marked Help On The Way for emergency {row.id}",
        },
        ts_iso,
    )
    db.commit()
    db.refresh(row)
    _cancel_escalation(row.id)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.responding", out)
    return out

def resolve_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
) -> EmergencyOut:
    if actor.role not in {"caregiver", "older_adult"}:
        raise HTTPException(
            status_code=403,
            detail="Only an active household caregiver or older adult may mark this alert safe.",
        )
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status in ("RESOLVED", "CANCELLED"):
        return _serialize_emergency(row, db)

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    created_dt = _parse_iso(row.created_at)
    resolution_secs = max(0, int((now_dt - created_dt).total_seconds())) if created_dt else 0

    if not row.acknowledged_by_id:
        row.acknowledged_by_id = actor.id
        row.acknowledged_by_name = actor.name
        row.acknowledged_at = ts_iso
        row.response_time_seconds = resolution_secs

    logs = _parse_log(row.escalation_log)
    note_suffix = f" ({body.note})" if body and body.note else ""
    logs.append(f"[{ts_clock}] Marked AS SAFE / RESOLVED by {actor.name} in {resolution_secs}s{note_suffix}.")

    row.status = "RESOLVED"
    row.resolved_by_name = actor.name
    row.resolved_at = ts_iso
    row.resolution_time_seconds = resolution_secs
    row.location_sharing_active = False
    row.location_status = "STOPPED"
    row.tracking_token = None
    row.updated_at = ts_iso
    row.escalation_log = json.dumps(logs)

    care_service.append_record_book_entry(
        db,
        household.id,
        "emergency.resolved",
        actor,
        {
            "emergency_id": row.id,
            "summary": f"{actor.name} marked {row.elderly_person_name} safe (resolved emergency {row.id} in {resolution_secs}s)",
        },
        ts_iso,
    )
    db.commit()
    db.refresh(row)
    _cancel_escalation(row.id)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.resolved", out)
    return out

def cancel_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
    body: EmergencyActionRequest | None = None,
) -> EmergencyOut:
    if actor.role not in {"caregiver", "older_adult"}:
        raise HTTPException(status_code=403, detail="Unauthorized emergency cancellation.")
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status in ("RESOLVED", "CANCELLED"):
        return _serialize_emergency(row, db)

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    logs = _parse_log(row.escalation_log)
    note_suffix = f" ({body.note})" if body and body.note else ""
    logs.append(f"[{ts_clock}] Accidental alert CANCELLED by {actor.name}{note_suffix}.")

    row.status = "CANCELLED"
    row.cancelled_by_name = actor.name
    row.cancelled_at = ts_iso
    row.location_sharing_active = False
    row.location_status = "STOPPED"
    row.tracking_token = None
    row.updated_at = ts_iso
    row.escalation_log = json.dumps(logs)

    care_service.append_record_book_entry(
        db,
        household.id,
        "emergency.cancelled",
        actor,
        {
            "emergency_id": row.id,
            "summary": f"{actor.name} cancelled emergency {row.id} (accidental alert / false alarm)",
        },
        ts_iso,
    )
    db.commit()
    db.refresh(row)
    _cancel_escalation(row.id)
    out = _serialize_emergency(row, db)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.cancelled", out)
    return out

