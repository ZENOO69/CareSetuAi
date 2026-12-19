from datetime import datetime
from zoneinfo import ZoneInfo
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.security import compute_sha256_chain, encrypt_json
from app.db.models import Household, HouseholdMember, RecordBookEntry, TaskRecord

def seed_demo_household(db: Session) -> None:
    if db.get(Household, "home-1"):
        return

    today_ist = datetime.now(ZoneInfo("Asia/Kolkata")).date().isoformat()

    household = Household(
        id="home-1",
        name="Prajwalit & Roshan Home",
        time_zone="Asia/Kolkata",
        address_label="Mumbai, Maharashtra, India",
        created_at=f"{today_ist}T07:00:00+05:30",
    )
    db.add(household)

    members = [
        HouseholdMember(
            id="mem-1",
            household_id="home-1",
            firebase_uid="demo-prajwalit",
            name="Prajwalit",
            role="caregiver",
            phone_e164="+919800000001",
            active=True,
            created_at=f"{today_ist}T07:00:00+05:30",
        ),
        HouseholdMember(
            id="mem-2",
            household_id="home-1",
            firebase_uid="demo-roshan",
            name="Roshan",
            role="caregiver",
            phone_e164="+919800000002",
            active=True,
            created_at=f"{today_ist}T07:00:00+05:30",
        ),
        HouseholdMember(
            id="mem-3",
            household_id="home-1",
            firebase_uid="demo-elder",
            name="Family Elder",
            role="older_adult",
            phone_e164="+919800000003",
            active=True,
            created_at=f"{today_ist}T07:00:00+05:30",
        ),
    ]
    db.add_all(members)

    tasks = [
        TaskRecord(
            id="task-1",
            household_id="home-1",
            title="Prepare breakfast",
            kind="routine",
            due_at=f"{today_ist}T08:30:00+05:30",
            owner_id="mem-1",
            status="done",
            version=2,
            completed_at=f"{today_ist}T08:40:00+05:30",
        ),
        TaskRecord(
            id="task-2",
            household_id="home-1",
            title="Pick up groceries",
            kind="household",
            due_at=f"{today_ist}T17:00:00+05:30",
            owner_id="mem-1",
            status="open",
            version=1,
            completed_at=None,
        ),
        TaskRecord(
            id="task-3",
            household_id="home-1",
            title="Evening clinic check-up",
            kind="appointment",
            due_at=f"{today_ist}T18:00:00+05:30",
            owner_id="mem-2",
            status="open",
            version=1,
            completed_at=None,
        ),
    ]
    db.add_all(tasks)

    existing_log = db.scalar(select(RecordBookEntry).where(RecordBookEntry.household_id == "home-1"))
    if not existing_log:
        created_at = f"{today_ist}T08:40:00+05:30"
        encrypted = encrypt_json(
            {"task_id": "task-1", "summary": "Marked done by Prajwalit", "version": 2}
        )
        entry_hash = compute_sha256_chain("GENESIS", encrypted, created_at, "mem-1", "task.completed")
        db.add(
            RecordBookEntry(
                id="rec-1",
                household_id="home-1",
                seq=1,
                event_type="task.completed",
                actor_id="mem-1",
                actor_name="Prajwalit",
                encrypted_payload=encrypted,
                prev_hash="GENESIS",
                entry_hash=entry_hash,
                created_at=created_at,
            )
        )

    db.commit()

