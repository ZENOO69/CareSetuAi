from datetime import datetime, timezone
from uuid import uuid4
from zoneinfo import ZoneInfo
from fastapi import HTTPException
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session
from app.core.security import (
    compute_sha256_chain,
    decrypt_json,
    decrypt_text,
    encrypt_json,
    encrypt_text,
    hash_password,
    verify_sha256_chain,
)
from app.services.time_service import get_india_now
from app.db.models import (
    HandoverRecord,
    Household,
    HouseholdMember,
    RecordBookEntry,
    TaskRecord,
    WellnessEntry,
)
from app.services.firebase_service import delete_doc_from_firestore, sync_doc_to_firestore
from app.schemas.care import (
    CreateTaskRequest,
    DayPlan,
    DeleteTaskOut,
    Handover,
    HouseholdSetupOut,
    HouseholdSetupRequest,
    InviteCaregiverRequest,
    Member,
    MemberDetail,
    RecordBookItemOut,
    RecordBookResponse,
    Task,
    UpdateTaskRequest,
    WellnessCreateRequest,
    WellnessEntryOut,
)

def now_in_zone(time_zone: str) -> str:
    dt, _ = get_india_now(sync_google=False, zone_name=time_zone or "Asia/Kolkata")
    return dt.isoformat(timespec="seconds")

def append_record_book_entry(
    db: Session,
    household_id: str,
    event_type: str,
    actor: HouseholdMember,
    payload: dict,
    timestamp_iso: str,
) -> RecordBookEntry:
    last = db.scalar(
        select(RecordBookEntry)
        .where(RecordBookEntry.household_id == household_id)
        .order_by(RecordBookEntry.seq.desc())
        .limit(1)
    )
    next_seq = (last.seq + 1) if last else 1
    prev_hash = last.entry_hash if last else "GENESIS"
    encrypted = encrypt_json(payload)
    entry_hash = compute_sha256_chain(prev_hash, encrypted, timestamp_iso, actor.id, event_type)

    entry = RecordBookEntry(
        id=f"rec-{uuid4().hex[:10]}",
        household_id=household_id,
        seq=next_seq,
        event_type=event_type,
        actor_id=actor.id,
        actor_name=actor.name,
        encrypted_payload=encrypted,
        prev_hash=prev_hash,
        entry_hash=entry_hash,
        created_at=timestamp_iso,
    )
    db.add(entry)
    sync_doc_to_firestore(
        f"households/{household_id}/record_book/{entry.id}",
        {
            "id": entry.id,
            "seq": entry.seq,
            "event_type": entry.event_type,
            "actor_id": entry.actor_id,
            "actor_name": entry.actor_name,
            "encrypted_payload": entry.encrypted_payload,
            "prev_hash": entry.prev_hash,
            "entry_hash": entry.entry_hash,
            "created_at": entry.created_at,
        },
    )
    return entry

def _serialize_task(db: Session, task: TaskRecord) -> Task:
    pending = db.scalar(
        select(HandoverRecord).where(
            HandoverRecord.task_id == task.id,
            HandoverRecord.status == "pending",
        )
    )
    pending_schema = (
        Handover(
            id=pending.id,
            recipient=Member(id=pending.recipient.id, name=pending.recipient.name),
            requested_at=pending.requested_at,
        )
        if pending
        else None
    )
    return Task(
        id=task.id,
        title=task.title,
        description=task.description,
        kind=task.kind,
        priority=task.priority if task.priority in {"low", "medium", "high", "urgent"} else "medium",
        due_at=task.due_at,
        owner=Member(id=task.owner.id, name=task.owner.name),
        created_by=Member(id=task.created_by.id, name=task.created_by.name) if task.created_by else None,
        consumer=Member(id=task.consumer.id, name=task.consumer.name) if task.consumer else None,
        status=task.status,
        version=task.version,
        pending_handover=pending_schema,
        created_at=task.created_at or None,
        updated_at=task.updated_at or None,
        completed_at=task.completed_at,
    )

def get_day_plan(db: Session, household: Household, actor: HouseholdMember) -> DayPlan:
    tasks = db.scalars(
        select(TaskRecord)
        .where(TaskRecord.household_id == household.id)
        .order_by(TaskRecord.due_at.asc())
    ).all()
    elder_member = db.scalar(
        select(HouseholdMember)
        .where(
            HouseholdMember.household_id == household.id,
            HouseholdMember.role == "older_adult",
            HouseholdMember.active.is_(True),
        )
        .order_by(HouseholdMember.created_at.desc())
        .limit(1)
    )
    local_dt, _ = get_india_now(sync_google=False, zone_name=household.time_zone or "Asia/Kolkata")
    local_date = local_dt.date().isoformat()
    return DayPlan(
        household_id=household.id,
        household_name=household.name,
        elder_name=elder_member.name if elder_member else "Family Elder",
        local_date=local_date,
        time_zone=household.time_zone,
        viewer=Member(id=actor.id, name=actor.name),
        role=actor.role,
        items=[_serialize_task(db, task) for task in tasks],
    )

def _emit_schedule_update(household_id: str, task_id: str | None = None) -> None:
    try:
        from app.services.emergency_service import _broadcast_household

        _broadcast_household(household_id, "schedule.updated", {"task_id": task_id})
    except Exception:
        return

def _resolve_task_consumer(
    db: Session,
    household_id: str,
    owner: HouseholdMember,
    consumer_id: str | None,
) -> HouseholdMember | None:
    if consumer_id:
        consumer = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.id == consumer_id,
                HouseholdMember.household_id == household_id,
                HouseholdMember.active.is_(True),
            )
        )
        if not consumer:
            raise HTTPException(status_code=422, detail="Select an active member in this household as consumer.")
        return consumer
    if owner.role == "older_adult":
        return owner
    return db.scalar(
        select(HouseholdMember)
        .where(
            HouseholdMember.household_id == household_id,
            HouseholdMember.role == "older_adult",
            HouseholdMember.active.is_(True),
        )
        .order_by(HouseholdMember.created_at.asc())
        .limit(1)
    )

def create_task(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    body: CreateTaskRequest,
) -> Task:
    if actor.role != "caregiver":
        raise HTTPException(
            status_code=403,
            detail="Elderly family member accounts have read-only schedule access; caregivers manage tasks.",
        )

    owner = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.id == body.owner_id,
            HouseholdMember.household_id == household.id,
            HouseholdMember.role.in_(("caregiver", "older_adult")),
            HouseholdMember.active.is_(True),
        )
    )
    if not owner:
        raise HTTPException(status_code=422, detail="Select an active caregiver or family elder in this household.")

    consumer = _resolve_task_consumer(db, household.id, owner, body.consumer_id)
    ts = now_in_zone(household.time_zone)

    task = TaskRecord(
        id=f"task-{uuid4().hex[:8]}",
        household_id=household.id,
        title=body.title.strip(),
        description=body.description.strip() if body.description and body.description.strip() else None,
        kind=body.kind,
        priority=body.priority,
        due_at=body.due_at,
        owner_id=owner.id,
        created_by_id=actor.id,
        consumer_id=consumer.id if consumer else None,
        status="open",
        version=1,
        created_at=ts,
        updated_at=ts,
        completed_at=None,
    )
    db.add(task)
    db.flush()

    append_record_book_entry(
        db,
        household.id,
        "task.created",
        actor,
        {
            "task_id": task.id,
            "summary": f"Scheduled '{task.title}' assigned to {owner.name}"
            + (f" for {consumer.name}" if consumer and consumer.id != owner.id else ""),
            "version": 1,
        },
        ts,
    )
    db.commit()
    db.refresh(task)
    out = _serialize_task(db, task)
    sync_doc_to_firestore(f"households/{household.id}/tasks/{task.id}", out.model_dump())
    _emit_schedule_update(household.id, task.id)
    return out

def update_task(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    task_id: str,
    body: UpdateTaskRequest,
) -> Task:
    if actor.role != "caregiver":
        raise HTTPException(
            status_code=403,
            detail="Elderly family member accounts have read-only schedule access; caregivers edit tasks.",
        )

    task = db.scalar(
        select(TaskRecord).where(TaskRecord.id == task_id, TaskRecord.household_id == household.id)
    )
    if not task:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")
    if task.version != body.expected_version:
        raise HTTPException(
            status_code=409,
            detail=f"This task changed to version {task.version} (currently assigned to {task.owner.name}). Reload today before trying again.",
        )

    ts = now_in_zone(household.time_zone)
    if body.title is not None:
        task.title = body.title.strip()
    if body.description is not None:
        cleaned = body.description.strip()
        task.description = cleaned if cleaned else None
    if body.kind is not None:
        task.kind = body.kind
    if body.priority is not None:
        task.priority = body.priority
    if body.due_at is not None:
        task.due_at = body.due_at
    if body.owner_id is not None:
        new_owner = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.id == body.owner_id,
                HouseholdMember.household_id == household.id,
                HouseholdMember.role.in_(("caregiver", "older_adult")),
                HouseholdMember.active.is_(True),
            )
        )
        if not new_owner:
            raise HTTPException(status_code=422, detail="Select an active caregiver or family elder in this household.")
        task.owner_id = new_owner.id
        if body.consumer_id is None and new_owner.role == "older_adult":
            task.consumer_id = new_owner.id
    if body.consumer_id is not None:
        if body.consumer_id == "":
            task.consumer_id = None
        else:
            new_consumer = db.scalar(
                select(HouseholdMember).where(
                    HouseholdMember.id == body.consumer_id,
                    HouseholdMember.household_id == household.id,
                    HouseholdMember.active.is_(True),
                )
            )
            if not new_consumer:
                raise HTTPException(status_code=422, detail="Select an active member in this household as consumer.")
            task.consumer_id = new_consumer.id
    if body.status is not None and body.status != task.status:
        task.status = body.status
        task.completed_at = ts if body.status == "done" else None

    task.version += 1
    task.updated_at = ts
    db.flush()
    db.refresh(task)
    append_record_book_entry(
        db,
        household.id,
        "task.updated",
        actor,
        {"task_id": task.id, "summary": f"Updated '{task.title}' (v{task.version})", "version": task.version},
        ts,
    )
    db.commit()
    db.refresh(task)
    out = _serialize_task(db, task)
    sync_doc_to_firestore(f"households/{household.id}/tasks/{task.id}", out.model_dump())
    _emit_schedule_update(household.id, task.id)
    return out

def delete_task(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    task_id: str,
) -> DeleteTaskOut:
    if actor.role != "caregiver":
        raise HTTPException(
            status_code=403,
            detail="Elderly family member accounts have read-only schedule access; caregivers delete tasks.",
        )

    task = db.scalar(
        select(TaskRecord).where(TaskRecord.id == task_id, TaskRecord.household_id == household.id)
    )
    if not task:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")

    ts = now_in_zone(household.time_zone)
    deleted_version = task.version
    deleted_title = task.title
    db.execute(delete(HandoverRecord).where(HandoverRecord.task_id == task.id))
    append_record_book_entry(
        db,
        household.id,
        "task.deleted",
        actor,
        {"task_id": task.id, "summary": f"Deleted '{deleted_title}' (v{deleted_version})", "version": deleted_version},
        ts,
    )
    db.delete(task)
    db.commit()
    delete_doc_from_firestore(f"households/{household.id}/tasks/{task_id}")
    _emit_schedule_update(household.id, task_id)
    return DeleteTaskOut(
        deleted=True,
        id=task_id,
        household_id=household.id,
        version=deleted_version,
    )

def request_handover(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    task_id: str,
    recipient_id: str,
    expected_version: int,
) -> Task:
    task = db.scalar(
        select(TaskRecord).where(TaskRecord.id == task_id, TaskRecord.household_id == household.id)
    )
    if not task:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")
    if task.owner_id != actor.id:
        raise HTTPException(status_code=403, detail="Only the current responsible caregiver can request a handover.")
    if task.version != expected_version:
        raise HTTPException(
            status_code=409,
            detail=f"This task changed to version {task.version} (currently assigned to {task.owner.name}). Reload today before trying again.",
        )
    if task.status != "open":
        raise HTTPException(status_code=409, detail="A completed task cannot be transferred.")

    existing_pending = db.scalar(
        select(HandoverRecord).where(
            HandoverRecord.task_id == task.id, HandoverRecord.status == "pending"
        )
    )
    if existing_pending:
        raise HTTPException(status_code=409, detail="A handover request is already pending for this task.")

    recipient = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.id == recipient_id,
            HouseholdMember.household_id == household.id,
            HouseholdMember.role == "caregiver",
            HouseholdMember.active.is_(True),
            HouseholdMember.id != actor.id,
        )
    )
    if not recipient:
        raise HTTPException(status_code=422, detail="Select another eligible caregiver in this household.")

    ts = now_in_zone(household.time_zone)
    req_count = db.scalar(select(func.count()).select_from(HandoverRecord)) or 0
    handover = HandoverRecord(
        id=f"req-{req_count + 1}",
        household_id=household.id,
        task_id=task.id,
        requester_id=actor.id,
        recipient_id=recipient.id,
        status="pending",
        requested_at=ts,
        resolved_at=None,
    )
    task.version += 1
    db.add(handover)
    append_record_book_entry(
        db,
        household.id,
        "handover.requested",
        actor,
        {
            "task_id": task.id,
            "summary": f"{actor.name} requested handover of '{task.title}' to {recipient.name} (owner remains {actor.name})",
            "version": task.version,
        },
        ts,
    )
    db.commit()
    db.refresh(task)
    out = _serialize_task(db, task)
    sync_doc_to_firestore(f"households/{household.id}/tasks/{task.id}", out.model_dump())
    _emit_schedule_update(household.id, task.id)
    return out

def respond_to_handover(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    handover_id: str,
    decision: str,
    expected_version: int,
) -> Task:
    handover = db.scalar(
        select(HandoverRecord).where(
            HandoverRecord.id == handover_id,
            HandoverRecord.household_id == household.id,
            HandoverRecord.status == "pending",
        )
    )
    if not handover:
        raise HTTPException(
            status_code=409,
            detail="This handover request is no longer pending. Reload today before trying again.",
        )
    if handover.recipient_id != actor.id:
        raise HTTPException(status_code=403, detail="Only the named recipient may accept or decline this handover.")

    task = db.get(TaskRecord, handover.task_id)
    if not task or task.household_id != household.id:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")
    if task.version != expected_version:
        raise HTTPException(
            status_code=409,
            detail=f"This task changed to version {task.version} (currently assigned to {task.owner.name}). Reload today before trying again.",
        )

    ts = now_in_zone(household.time_zone)
    accepted = decision == "accept"
    if accepted:
        task.owner_id = handover.recipient_id
        handover.status = "accepted"
    else:
        handover.status = "declined"

    handover.resolved_at = ts
    task.version += 1
    db.flush()
    db.refresh(task)

    summary = (
        f"{actor.name} accepted handover of '{task.title}' — {task.owner.name} is now responsible"
        if accepted
        else f"{actor.name} declined handover of '{task.title}' — {task.owner.name} remains responsible"
    )
    append_record_book_entry(
        db,
        household.id,
        "handover.accepted" if accepted else "handover.declined",
        actor,
        {"task_id": task.id, "summary": summary, "version": task.version},
        ts,
    )
    db.commit()
    db.refresh(task)
    out = _serialize_task(db, task)
    sync_doc_to_firestore(f"households/{household.id}/tasks/{task.id}", out.model_dump())
    _emit_schedule_update(household.id, task.id)
    return out

def complete_task(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    task_id: str,
    expected_version: int,
) -> Task:
    task = db.scalar(
        select(TaskRecord).where(TaskRecord.id == task_id, TaskRecord.household_id == household.id)
    )
    if not task:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")
    is_assigned_consumer = actor.role == "older_adult" and (
        task.owner_id == actor.id or task.consumer_id == actor.id
    )
    is_responsible_caregiver = actor.role == "caregiver" and task.owner_id == actor.id
    if not is_assigned_consumer and not is_responsible_caregiver:
        raise HTTPException(status_code=403, detail="Only the assigned person or responsible caregiver can mark this task done.")
    if task.version != expected_version:
        raise HTTPException(
            status_code=409,
            detail=f"This task changed to version {task.version} (currently assigned to {task.owner.name}). Reload today before trying again.",
        )
    if task.status == "done":
        raise HTTPException(status_code=409, detail="This task is already completed.")

    ts = now_in_zone(household.time_zone)
    pending = db.scalar(
        select(HandoverRecord).where(
            HandoverRecord.task_id == task.id, HandoverRecord.status == "pending"
        )
    )
    if pending:
        pending.status = "cancelled"
        pending.resolved_at = ts

    task.status = "done"
    task.completed_at = ts
    task.updated_at = ts
    task.version += 1
    append_record_book_entry(
        db,
        household.id,
        "task.completed",
        actor,
        {"task_id": task.id, "summary": f"'{task.title}' marked done by {actor.name}", "version": task.version},
        ts,
    )
    db.commit()
    db.refresh(task)
    out = _serialize_task(db, task)
    sync_doc_to_firestore(f"households/{household.id}/tasks/{task.id}", out.model_dump())
    _emit_schedule_update(household.id, task.id)
    return out

def list_members(db: Session, household_id: str) -> list[MemberDetail]:
    members = db.scalars(
        select(HouseholdMember).where(HouseholdMember.household_id == household_id)
    ).all()
    return [
        MemberDetail(
            id=m.id,
            name=m.name,
            email=m.email,
            role=m.role,
            phone_e164=m.phone_e164,
            active=m.active,
        )
        for m in members
    ]

def invite_caregiver(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    body: InviteCaregiverRequest,
) -> MemberDetail:
    ts = now_in_zone(household.time_zone)
    member_role = "older_adult" if body.role == "older_adult" else "caregiver"
    clean_email = body.email.strip().lower() if body.email and body.email.strip() else None
    if clean_email:
        existing_email = db.scalar(
            select(HouseholdMember).where(
                HouseholdMember.household_id == household.id,
                HouseholdMember.email == clean_email,
                HouseholdMember.active.is_(True),
            )
        )
        if existing_email:
            raise HTTPException(status_code=409, detail="An active household member with this email already exists.")
    member = HouseholdMember(
        id=f"mem-{uuid4().hex[:6]}",
        household_id=household.id,
        firebase_uid=None,
        name=body.name.strip(),
        email=clean_email,
        role=member_role,
        phone_e164=body.phone_e164.strip() if body.phone_e164 else None,
        active=True,
        created_at=ts,
    )
    db.add(member)
    append_record_book_entry(
        db,
        household.id,
        "family.invited",
        actor,
        {"member_id": member.id, "summary": f"{actor.name} invited {member_role.replace('_', ' ')} {member.name}"},
        ts,
    )
    db.commit()
    db.refresh(member)
    sync_doc_to_firestore(
        f"households/{household.id}/members/{member.id}",
        {
            "id": member.id,
            "name": member.name,
            "email": member.email,
            "role": member.role,
            "phone_e164": member.phone_e164,
            "active": member.active,
            "created_at": member.created_at,
        },
    )
    _emit_schedule_update(household.id, None)
    return MemberDetail(
        id=member.id,
        name=member.name,
        email=member.email,
        role=member_role,
        phone_e164=member.phone_e164,
        active=member.active,
    )

def revoke_member_access(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    member_id: str,
) -> MemberDetail:
    target = db.scalar(
        select(HouseholdMember).where(
            HouseholdMember.id == member_id,
            HouseholdMember.household_id == household.id,
        )
    )
    if not target:
        raise HTTPException(status_code=404, detail="Resource unavailable in this household.")
    if target.id == actor.id or target.role == "older_adult":
        raise HTTPException(status_code=403, detail="Cannot revoke your own or the older adult's access.")

    target.active = False
    ts = now_in_zone(household.time_zone)
    append_record_book_entry(
        db,
        household.id,
        "family.revoked",
        actor,
        {"member_id": target.id, "summary": f"{actor.name} revoked access for {target.name}"},
        ts,
    )
    db.commit()
    db.refresh(target)
    sync_doc_to_firestore(
        f"households/{household.id}/members/{target.id}",
        {
            "id": target.id,
            "name": target.name,
            "role": target.role,
            "phone_e164": target.phone_e164,
            "active": target.active,
        },
    )
    return MemberDetail(
        id=target.id,
        name=target.name,
        role=target.role,
        phone_e164=target.phone_e164,
        active=target.active,
    )

def add_wellness_entry(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    body: WellnessCreateRequest,
) -> WellnessEntryOut:
    ts = now_in_zone(household.time_zone)
    encrypted_note = encrypt_text(body.note)
    entry_hash = compute_sha256_chain("WELLNESS", encrypted_note, ts, actor.id, f"wellness.{body.mood}")
    entry = WellnessEntry(
        id=f"well-{uuid4().hex[:8]}",
        household_id=household.id,
        author_id=actor.id,
        mood=body.mood,
        encrypted_note=encrypted_note,
        sha256_hash=entry_hash,
        recorded_at=ts,
    )
    db.add(entry)
    append_record_book_entry(
        db,
        household.id,
        "wellness.logged",
        actor,
        {"wellness_id": entry.id, "summary": f"{actor.name} logged a '{body.mood}' wellness diary note"},
        ts,
    )
    db.commit()
    db.refresh(entry)
    sync_doc_to_firestore(
        f"households/{household.id}/wellness/{entry.id}",
        {
            "id": entry.id,
            "author_id": actor.id,
            "mood": entry.mood,
            "encrypted_note": entry.encrypted_note,
            "sha256_hash": entry.sha256_hash,
            "recorded_at": entry.recorded_at,
        },
    )
    return WellnessEntryOut(
        id=entry.id,
        author=Member(id=actor.id, name=actor.name),
        mood=entry.mood,
        note=body.note,
        sha256_hash=entry.sha256_hash,
        recorded_at=entry.recorded_at,
    )

def list_wellness_entries(db: Session, household_id: str) -> list[WellnessEntryOut]:
    rows = db.scalars(
        select(WellnessEntry)
        .where(WellnessEntry.household_id == household_id)
        .order_by(WellnessEntry.recorded_at.desc())
    ).all()
    return [
        WellnessEntryOut(
            id=row.id,
            author=Member(id=row.author.id, name=row.author.name),
            mood=row.mood,
            note=decrypt_text(row.encrypted_note),
            sha256_hash=row.sha256_hash,
            recorded_at=row.recorded_at,
        )
        for row in rows
    ]

def get_record_book(db: Session, household_id: str) -> RecordBookResponse:
    rows = db.scalars(
        select(RecordBookEntry)
        .where(RecordBookEntry.household_id == household_id)
        .order_by(RecordBookEntry.seq.desc())
    ).all()
    chain_valid = verify_sha256_chain(list(rows))
    items: list[RecordBookItemOut] = []
    for row in rows:
        payload = decrypt_json(row.encrypted_payload)
        summary = str(payload.get("summary") or row.event_type)
        items.append(
            RecordBookItemOut(
                id=row.id,
                seq=row.seq,
                event_type=row.event_type,
                actor_name=row.actor_name,
                summary=summary,
                prev_hash=row.prev_hash,
                entry_hash=row.entry_hash,
                created_at=row.created_at,
            )
        )
    return RecordBookResponse(household_id=household_id, chain_valid=chain_valid, entries=items)

def update_household_setup(
    db: Session,
    household: Household,
    actor: HouseholdMember,
    body: HouseholdSetupRequest,
) -> HouseholdSetupOut:
    ts = now_in_zone(household.time_zone)
    household.name = body.household_name.strip()
    if body.address_label is not None:
        household.address_label = body.address_label.strip() or None
    if body.latitude is not None:
        household.latitude = body.latitude
    if body.longitude is not None:
        household.longitude = body.longitude
    if body.caretaker_passcode and body.caretaker_passcode.strip():
        p_hash, p_salt = hash_password(body.caretaker_passcode.strip())
        household.caretaker_passcode_hash = p_hash
        household.caretaker_passcode_salt = p_salt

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
    if elder:
        elder.name = body.elder_name.strip()
        if body.elder_phone is not None:
            elder.phone_e164 = body.elder_phone.strip() or None
    else:
        elder = HouseholdMember(
            id=f"mem-{uuid4().hex[:8]}",
            household_id=household.id,
            firebase_uid=None,
            name=body.elder_name.strip(),
            role="older_adult",
            phone_e164=body.elder_phone.strip() if body.elder_phone else None,
            active=True,
            created_at=ts,
        )
        db.add(elder)
        db.flush()

    caregivers = db.scalars(
        select(HouseholdMember)
        .where(
            HouseholdMember.household_id == household.id,
            HouseholdMember.role == "caregiver",
            HouseholdMember.active.is_(True),
        )
        .order_by(HouseholdMember.created_at.asc())
    ).all()

    primary_caregiver = caregivers[0] if len(caregivers) > 0 else None
    secondary_caregiver = caregivers[1] if len(caregivers) > 1 else None

    if body.primary_caregiver_name and primary_caregiver:
        primary_caregiver.name = body.primary_caregiver_name.strip()
    if body.secondary_caregiver_name and secondary_caregiver:
        secondary_caregiver.name = body.secondary_caregiver_name.strip()

    cleared_tasks = 0
    if body.clear_sample_tasks:
        sample_tasks = db.scalars(
            select(TaskRecord).where(
                TaskRecord.household_id == household.id,
                TaskRecord.id.in_(("task-1", "task-2", "task-3")),
            )
        ).all()
        for stask in sample_tasks:
            for ho in db.scalars(
                select(HandoverRecord).where(HandoverRecord.task_id == stask.id)
            ).all():
                db.delete(ho)
            db.delete(stask)
            cleared_tasks += 1

    append_record_book_entry(
        db,
        household.id,
        "household.setup_updated",
        actor,
        {
            "summary": f"Updated household '{household.name}' for {elder.name}",
            "elder_name": elder.name,
        },
        ts,
    )
    db.commit()

    synced = sync_doc_to_firestore(
        f"households/{household.id}",
        {
            "id": household.id,
            "name": household.name,
            "elder_name": elder.name,
            "time_zone": household.time_zone,
        },
    )
    for m in [elder, primary_caregiver, secondary_caregiver]:
        if m:
            sync_doc_to_firestore(
                f"households/{household.id}/members/{m.id}",
                {"id": m.id, "name": m.name, "role": m.role, "phone_e164": m.phone_e164, "active": m.active},
            )

    _emit_schedule_update(household.id, None)
    return HouseholdSetupOut(
        household_id=household.id,
        household_name=household.name,
        elder_name=elder.name,
        primary_caregiver_name=primary_caregiver.name if primary_caregiver else actor.name,
        secondary_caregiver_name=secondary_caregiver.name if secondary_caregiver else "",
        cleared_tasks=cleared_tasks,
        firestore_synced=synced,
    )

