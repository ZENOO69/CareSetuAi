from __future__ import annotations

import asyncio
from datetime import datetime
import json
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
from app.db.models import EmergencyAlert, Household, HouseholdMember
from app.db.session import SessionLocal
from app.schemas.care import EmergencyActionRequest, EmergencyOut, EmergencyTriggerRequest
from app.services import care_service
from app.services.firebase_service import send_fcm_to_household, sync_doc_to_firestore
from app.services.time_service import get_india_now

STAGE_2_DELAY_SECONDS = 30.0
STAGE_3_DELAY_SECONDS = 60.0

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

def _serialize_emergency(row: EmergencyAlert) -> EmergencyOut:
    return EmergencyOut(
        id=row.id,
        household_id=row.household_id,
        elderly_person_id=row.elderly_person_id,
        elderly_person_name=row.elderly_person_name,
        elderly_photo_url=row.elderly_photo_url,
        triggered_by_id=row.triggered_by_id,
        triggered_by_name=row.triggered_by_name,
        emergency_type=row.emergency_type,
        is_simulation=row.is_simulation,
        reason=row.reason,
        location_label=row.location_label,
        latitude=row.latitude,
        longitude=row.longitude,
        maps_url=row.maps_url,
        emergency_contact_phone=row.emergency_contact_phone,
        status=row.status,
        escalation_stage=row.escalation_stage,
        escalation_log=_parse_log(row.escalation_log),
        silenced_at=row.silenced_at,
        acknowledged_by_id=row.acknowledged_by_id,
        acknowledged_by_name=row.acknowledged_by_name,
        acknowledged_at=row.acknowledged_at,
        response_time_seconds=row.response_time_seconds,
        resolved_by_name=row.resolved_by_name,
        resolved_at=row.resolved_at,
        resolution_time_seconds=row.resolution_time_seconds,
        sha256_hash=row.sha256_hash,
        created_at=row.created_at,
    )

def _sync_emergency_firestore(out: EmergencyOut) -> None:
    payload = out.model_dump()
    sync_doc_to_firestore(f"households/{out.household_id}/emergencies/{out.id}", payload)
    if out.status in ("ACTIVE", "ACKNOWLEDGED"):
        sync_doc_to_firestore(f"households/{out.household_id}/meta/active_emergency", payload)
    else:
        sync_doc_to_firestore(
            f"households/{out.household_id}/meta/active_emergency",
            {"id": None, "status": "RESOLVED", "last_resolved_id": out.id},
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

async def _send_twilio_alerts(
    targets: list[str],
    elder_name: str,
    reason: str,
    maps_url: str | None,
) -> list[str]:
    settings = get_settings()
    if not settings.twilio_configured or not targets:
        return [
            "Stage 3 (60s): Twilio SMS/Voice skipped — configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_FROM_NUMBER for real phone alerts."
        ]

    sid = settings.twilio_account_sid.strip()
    token = settings.twilio_auth_token.strip()
    from_num = settings.twilio_from_number.strip()
    msg_body = (
        f"ELDER CARE AI EMERGENCY: {elder_name} needs help ({reason}). "
        + (f"Location: {maps_url}" if maps_url else "Open dashboard now.")
    )
    twiml = (
        "<Response><Say voice='alice' language='en-IN'>"
        f"Emergency! Emergency! {elder_name} needs immediate assistance. Reason: {reason}. Please check Elder Care A I immediately."
        "</Say></Response>"
    )

    logs: list[str] = []
    async with httpx.AsyncClient(timeout=10.0, auth=(sid, token)) as client:
        for phone in targets[:4]:
            try:
                sms_resp = await client.post(
                    f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json",
                    data={"From": from_num, "To": phone, "Body": msg_body},
                )
                if 200 <= sms_resp.status_code < 300:
                    logs.append(f"Stage 3 (60s): Confirmed SMS sent to {phone}.")
                else:
                    logs.append(f"Stage 3 (60s): SMS to {phone} failed ({sms_resp.status_code}).")
            except Exception as exc:
                logs.append(f"Stage 3 (60s): SMS error for {phone}: {str(exc)[:80]}")

            try:
                call_resp = await client.post(
                    f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Calls.json",
                    data={"From": from_num, "To": phone, "Twiml": twiml},
                )
                if 200 <= call_resp.status_code < 300:
                    logs.append(f"Stage 3 (60s): Confirmed phone call placed to {phone}.")
                else:
                    logs.append(f"Stage 3 (60s): Call to {phone} failed ({call_resp.status_code}).")
            except Exception as exc:
                logs.append(f"Stage 3 (60s): Call error for {phone}: {str(exc)[:80]}")
    return logs

async def _run_escalation_loop(emergency_id: str) -> None:
    try:
        await asyncio.sleep(STAGE_2_DELAY_SECONDS)
        with SessionLocal() as db:
            row = db.get(EmergencyAlert, emergency_id)
            if not row or row.status != "ACTIVE":
                return
            logs = _parse_log(row.escalation_log)
            ts, _ = get_india_now(sync_google=False)
            ts_str = ts.strftime("%I:%M:%S %p IST")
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
            else:
                sent, failed, fcm_note = send_fcm_to_household(
                    db,
                    row.household_id,
                    title=f"URGENT ESCALATION: {row.elderly_person_name}",
                    body=f"Unacknowledged emergency ({row.reason}). Secondary caregivers alerted.",
                    data={"emergency_id": row.id, "type": row.emergency_type, "stage": "2"},
                )
                logs.append(f"[{ts_str}] Stage 2 (30s): Secondary caregivers alerted ({secondary_names}); {fcm_note}")
            row.escalation_stage = 2
            row.escalation_log = json.dumps(logs)
            db.commit()
            db.refresh(row)
            out = _serialize_emergency(row)
            _sync_emergency_firestore(out)
            await emergency_ws_manager.broadcast(
                row.household_id, {"event": "emergency.escalated", "emergency": out.model_dump()}
            )

        await asyncio.sleep(max(1.0, STAGE_3_DELAY_SECONDS - STAGE_2_DELAY_SECONDS))
        with SessionLocal() as db:
            row = db.get(EmergencyAlert, emergency_id)
            if not row or row.status != "ACTIVE":
                return
            logs = _parse_log(row.escalation_log)
            ts, _ = get_india_now(sync_google=False)
            ts_str = ts.strftime("%I:%M:%S %p IST")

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
                    f"[{ts_str}] Stage 3 (60s) [Simulation]: SMS & voice call escalation preview only — no real SMS/calls sent."
                )
            else:
                twilio_logs = await _send_twilio_alerts(
                    targets, row.elderly_person_name, row.reason, row.maps_url
                )
                logs.extend(f"[{ts_str}] {entry}" for entry in twilio_logs)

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
                    except Exception as exc:
                        logs.append(f"[{ts_str}] Stage 3 Webhook failed: {str(exc)[:80]}")

            row.escalation_stage = 3
            row.escalation_log = json.dumps(logs)
            db.commit()
            db.refresh(row)
            out = _serialize_emergency(row)
            _sync_emergency_firestore(out)
            await emergency_ws_manager.broadcast(
                row.household_id, {"event": "emergency.escalated", "emergency": out.model_dump()}
            )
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
    with SessionLocal() as db:
        rows = db.scalars(select(EmergencyAlert).where(EmergencyAlert.status == "ACTIVE")).all()
        for row in rows:
            _start_escalation(row.id)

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

    lat = body.latitude if body.latitude is not None else household.latitude
    lng = body.longitude if body.longitude is not None else household.longitude
    loc_label = (body.location_label or "").strip() or household.address_label or "Home Residence, Mumbai"
    if lat is not None and lng is not None:
        maps_url = f"https://maps.google.com/?q={lat:.6f},{lng:.6f}"
    else:
        maps_url = f"https://maps.google.com/?q={quote_plus(loc_label)}"

    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    emergency_id = f"emg-{uuid4().hex[:10]}"

    primary_names = caregivers[0].name if caregivers else "Primary caregiver"
    if body.is_simulation:
        stage1_log = [
            f"[{ts_clock}] [SIMULATION] Stage 1 (0s): Alert active on all caregiver screens for {primary_names}. Real SMS/calls disabled."
        ]
    else:
        _, _, fcm_note = send_fcm_to_household(
            db,
            household.id,
            title=f"EMERGENCY ALERT: {elder_name}",
            body=f"{body.reason} • {loc_label}",
            data={
                "emergency_id": emergency_id,
                "type": body.emergency_type,
                "elder_name": elder_name,
            },
        )
        stage1_log = [
            f"[{ts_clock}] Stage 1 (0s): Primary caregiver ({primary_names}) alerted live. {fcm_note}"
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
        is_simulation=body.is_simulation,
        reason=body.reason.strip(),
        location_label=loc_label,
        latitude=lat,
        longitude=lng,
        maps_url=maps_url,
        emergency_contact_phone=phone_candidate,
        status="ACTIVE",
        escalation_stage=1,
        escalation_log=json.dumps(stage1_log),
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

    out = _serialize_emergency(row)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.created", out)
    _start_escalation(row.id)
    return out

def list_emergencies(db: Session, household_id: str) -> list[EmergencyOut]:
    rows = db.scalars(
        select(EmergencyAlert)
        .where(EmergencyAlert.household_id == household_id)
        .order_by(EmergencyAlert.created_at.desc())
    ).all()
    return [_serialize_emergency(r) for r in rows]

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

def silence_emergency(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    emergency_id: str,
) -> EmergencyOut:
    row = _get_household_emergency(db, household.id, emergency_id)
    if row.status == "RESOLVED":
        raise HTTPException(status_code=409, detail="Emergency is already resolved.")
    now_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    ts_iso = now_dt.isoformat(timespec="seconds")
    ts_clock = now_dt.strftime("%I:%M:%S %p IST")
    logs = _parse_log(row.escalation_log)
    logs.append(f"[{ts_clock}] Alarm silenced locally by {actor.name} (emergency status remains {row.status}).")
    row.silenced_at = ts_iso
    row.escalation_log = json.dumps(logs)
    db.commit()
    db.refresh(row)
    out = _serialize_emergency(row)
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
    if row.status == "RESOLVED":
        raise HTTPException(status_code=409, detail="Emergency is already resolved.")
    if row.status == "ACKNOWLEDGED":
        return _serialize_emergency(row)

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
    out = _serialize_emergency(row)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.acknowledged", out)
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
    if row.status == "RESOLVED":
        return _serialize_emergency(row)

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
    out = _serialize_emergency(row)
    _sync_emergency_firestore(out)
    _broadcast_out("emergency.resolved", out)
    return out

