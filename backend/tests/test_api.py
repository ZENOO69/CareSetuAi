import os
from pathlib import Path
from cryptography.fernet import Fernet

os.environ["DATABASE_URL"] = "sqlite:///./test_suite.db"
os.environ["CARE_ENCRYPTION_KEY"] = Fernet.generate_key().decode()
os.environ["FIREBASE_PROJECT_ID"] = ""
os.environ["GOOGLE_APPLICATION_CREDENTIALS"] = ""
os.environ["NVIDIA_API_KEY"] = ""
os.environ["GEMINI_API_KEY"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select
from app.core.security import verify_sha256_chain
from app.db.models import CareProfile, RecordBookEntry, UserAccount, WellnessEntry
from app.db.seed import seed_demo_household
from app.db.session import Base, SessionLocal, engine
from app.main import app


@pytest.fixture(autouse=True)
def clean_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_demo_household(db)
    yield


@pytest.fixture(scope="session", autouse=True)
def remove_test_db():
    yield
    engine.dispose()
    Path("test_suite.db").unlink(missing_ok=True)


client = TestClient(app)


def test_health():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok"}


def test_handover_accept_and_complete_lifecycle():
    today = client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": "mem-1"})
    assert today.status_code == 200
    groceries = next(item for item in today.json()["items"] if item["id"] == "task-2")
    assert groceries["owner"]["name"] == "Prajwalit"
    assert groceries["version"] == 1

    # Prajwalit offers handover to Roshan -> Prajwalit remains owner at v2
    offer = client.post(
        "/api/v1/households/home-1/tasks/task-2/handovers",
        headers={"X-Demo-Actor": "mem-1"},
        json={"recipient_id": "mem-2", "expected_version": 1},
    )
    assert offer.status_code == 201
    offered = offer.json()
    assert offered["owner"]["name"] == "Prajwalit"
    assert offered["version"] == 2
    req_id = offered["pending_handover"]["id"]

    # Stale expected_version returns 409
    stale = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-2"},
        json={"decision": "accept", "expected_version": 1},
    )
    assert stale.status_code == 409

    # Roshan accepts -> Roshan becomes owner at v3
    accept = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-2"},
        json={"decision": "accept", "expected_version": 2},
    )
    assert accept.status_code == 200
    assert accept.json()["owner"]["name"] == "Roshan"
    assert accept.json()["version"] == 3
    assert accept.json()["pending_handover"] is None

    # Roshan marks done -> v4
    done = client.post(
        "/api/v1/households/home-1/tasks/task-2/complete",
        headers={"X-Demo-Actor": "mem-2"},
        json={"expected_version": 3},
    )
    assert done.status_code == 200
    assert done.json()["status"] == "done"
    assert done.json()["version"] == 4


def test_handover_decline_and_permissions():
    offer = client.post(
        "/api/v1/households/home-1/tasks/task-2/handovers",
        headers={"X-Demo-Actor": "mem-1"},
        json={"recipient_id": "mem-2", "expected_version": 1},
    )
    req_id = offer.json()["pending_handover"]["id"]

    # Older adult Family Elder cannot respond or complete
    denied = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-3"},
        json={"decision": "accept", "expected_version": 2},
    )
    assert denied.status_code == 403

    # Roshan declines -> Prajwalit remains owner at v3
    decline = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-2"},
        json={"decision": "decline", "expected_version": 2},
    )
    assert decline.status_code == 200
    assert decline.json()["owner"]["name"] == "Prajwalit"
    assert decline.json()["version"] == 3
    assert decline.json()["pending_handover"] is None

    # Cross-household access denied with 404
    cross = client.get("/api/v1/households/other-home/today", headers={"X-Demo-Actor": "mem-1"})
    assert cross.status_code == 404


def test_encrypted_wellness_sha256_record_book_and_sos():
    # Wellness diary stores ciphertext in DB, returns decrypted note to authorized member
    secret_note = "Blood pressure normal at 118/76, ate lunch well."
    w_res = client.post(
        "/api/v1/households/home-1/wellness",
        headers={"X-Demo-Actor": "mem-1"},
        json={"mood": "calm", "note": secret_note},
    )
    assert w_res.status_code == 201
    assert w_res.json()["note"] == secret_note

    with SessionLocal() as db:
        row = db.scalar(select(WellnessEntry).where(WellnessEntry.household_id == "home-1"))
        assert row is not None
        assert secret_note not in row.encrypted_note
        assert len(row.sha256_hash) == 64

    # Trigger SOS alert
    sos_res = client.post(
        "/api/v1/households/home-1/sos",
        headers={"X-Demo-Actor": "mem-3"},
        json={"reason": "Missed evening medicine countdown", "notify_phone": "+919800000099"},
    )
    assert sos_res.status_code == 201
    assert "+919800000099" in sos_res.json()["recipients_summary"]
    assert len(sos_res.json()["sha256_hash"]) == 64

    # Record book chain integrity check
    hist = client.get("/api/v1/households/home-1/history", headers={"X-Demo-Actor": "mem-1"})
    assert hist.status_code == 200
    assert hist.json()["chain_valid"] is True
    assert len(hist.json()["entries"]) >= 3

    # Verify tampering breaks SHA-256 chain
    with SessionLocal() as db:
        entries = list(db.scalars(select(RecordBookEntry)).all())
        assert verify_sha256_chain(entries) is True
        entries[0].entry_hash = "0" * 64
        assert verify_sha256_chain(entries) is False


def test_schedule_create_and_family_invite_revoke():
    created = client.post(
        "/api/v1/households/home-1/tasks",
        headers={"X-Demo-Actor": "mem-1"},
        json={
            "title": "Evening walk",
            "kind": "routine",
            "due_at": "2027-01-10T19:00:00+05:30",
            "owner_id": "mem-2",
        },
    )
    assert created.status_code == 201
    assert created.json()["owner"]["name"] == "Roshan"

    invited = client.post(
        "/api/v1/households/home-1/members",
        headers={"X-Demo-Actor": "mem-1"},
        json={"name": "Roshan Care", "phone_e164": "+919811112222"},
    )
    assert invited.status_code == 201
    invited_id = invited.json()["id"]

    # Invited caregiver can read today while active
    assert (
        client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": invited_id}).status_code
        == 200
    )

    # Revoke caregiver access
    revoked = client.post(
        f"/api/v1/households/home-1/members/{invited_id}/revoke",
        headers={"X-Demo-Actor": "mem-1"},
    )
    assert revoked.status_code == 200
    assert revoked.json()["active"] is False

    # Revoked member can no longer read today
    assert (
        client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": invited_id}).status_code
        == 403
    )


def test_account_register_login_and_session_access():
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Prajwalit",
            "email": "prajwalit.coord@caresetu.org",
            "password": "StrongPassword123",
            "role": "coordinator",
            "organization_name": "Prajwalit & Roshan Home",
            "phone_e164": "+919822001122",
            "preferred_language": "mr",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    assert token.startswith("cs.")
    assert reg.json()["account"]["hash_algorithm"] == "pbkdf2_hmac_sha256"

    # Confirm password is never stored plaintext in user_accounts
    with SessionLocal() as db:
        acct = db.scalar(select(UserAccount).where(UserAccount.email == "prajwalit.coord@caresetu.org"))
        assert acct is not None
        assert acct.password_hash != "StrongPassword123"
        assert len(acct.password_salt) == 32

    # Wrong password rejected with 401
    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "prajwalit.coord@caresetu.org", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

    # Valid login works and token unlocks /auth/me and /today without X-Demo-Actor
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "prajwalit.coord@caresetu.org", "password": "StrongPassword123"},
    )
    assert login.status_code == 200
    bearer = {"Authorization": f"Bearer {login.json()['access_token']}"}
    me = client.get("/api/v1/auth/me", headers=bearer)
    assert me.status_code == 200
    assert me.json()["full_name"] == "Prajwalit"

    today = client.get("/api/v1/households/home-1/today", headers=bearer)
    assert today.status_code == 200
    assert today.json()["viewer"]["name"] == "Prajwalit"


def test_profile_intake_and_firebase_status():
    status = client.get("/api/v1/system/firebase-status")
    assert status.status_code == 200
    assert status.json()["sql_database"]["connected"] is True

    saved = client.post(
        "/api/v1/profiles",
        headers={"X-Demo-Actor": "mem-1"},
        json={
            "full_name": "Roshan",
            "email": "roshan@caresetu.org",
            "password": "ClinicPass999",
            "role": "caregiver",
            "organization_name": "Prajwalit & Roshan Home",
            "phone_e164": "+919822009900",
            "emergency_contact_name": "Prajwalit",
            "emergency_contact_phone": "+919800000001",
            "care_notes": "Diabetes medication at 8 AM before breakfast.",
        },
    )
    assert saved.status_code == 201
    assert saved.json()["has_credentials"] is True
    assert saved.json()["hash_algorithm"] == "pbkdf2_hmac_sha256"

    with SessionLocal() as db:
        prof = db.scalar(select(CareProfile).where(CareProfile.email == "roshan@caresetu.org"))
        assert prof is not None
        assert "Diabetes medication" not in prof.encrypted_care_notes

    listed = client.get("/api/v1/profiles", headers={"X-Demo-Actor": "mem-1"})
    assert listed.status_code == 200
    assert any(p["email"] == "roshan@caresetu.org" for p in listed.json())


def test_health_assistant_chat_grounding_and_triage():
    routine = client.post(
        "/api/v1/households/home-1/assistant/chat",
        headers={"X-Demo-Actor": "mem-1"},
        json={
            "message": "What medicines or tasks are open today?",
            "language": "en",
            "via_voice": False,
        },
    )
    assert routine.status_code == 200
    routine_data = routine.json()
    assert routine_data["triage_level"] == "routine"
    assert routine_data["suggest_sos"] is False
    assert len(routine_data["referenced_tasks"]) > 0
    assert "not a medical diagnosis" in routine_data["disclaimer"].lower()

    urgent_hi = client.post(
        "/api/v1/households/home-1/assistant/chat",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "message": "मुझे सीने में दर्द और सांस लेने में दिक्कत है",
            "language": "hi",
            "via_voice": True,
        },
    )
    assert urgent_hi.status_code == 200
    urgent_data = urgent_hi.json()
    assert urgent_data["triage_level"] == "urgent"
    assert urgent_data["suggest_sos"] is True
    assert "SOS" in urgent_data["reply"]

    unknown = client.post(
        "/api/v1/households/other-home/assistant/chat",
        headers={"X-Demo-Actor": "mem-1"},
        json={"message": "Hello", "language": "en"},
    )
    assert unknown.status_code == 404


def test_dynamic_household_setup_updates_elder_name_and_assistant():
    setup_res = client.put(
        "/api/v1/households/home-1/setup",
        headers={"X-Demo-Actor": "mem-1"},
        json={
            "household_name": "Dadaji Care Villa",
            "elder_name": "Dadaji",
            "primary_caregiver_name": "Prajwalit",
            "secondary_caregiver_name": "Roshan",
            "elder_phone": "+919877776666",
            "clear_sample_tasks": False,
        },
    )
    assert setup_res.status_code == 200
    payload = setup_res.json()
    assert payload["household_name"] == "Dadaji Care Villa"
    assert payload["elder_name"] == "Dadaji"

    today_res = client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": "mem-3"})
    assert today_res.status_code == 200
    today = today_res.json()
    assert today["household_name"] == "Dadaji Care Villa"
    assert today["elder_name"] == "Dadaji"
    assert today["viewer"]["name"] == "Dadaji"

    chat_res = client.post(
        "/api/v1/households/home-1/assistant/chat",
        headers={"X-Demo-Actor": "mem-1"},
        json={"message": "Summary please", "language": "en"},
    )
    assert chat_res.status_code == 200
    assert "Dadaji" in chat_res.json()["reply"]
    assert any("Dadaji" in p for p in chat_res.json()["suggested_prompts"])


def test_mumbai_time_and_consumer_caretaker_password_gate():
    t_res = client.get("/api/v1/system/time")
    assert t_res.status_code == 200
    t_data = t_res.json()
    assert t_data["time_zone"] == "Asia/Kolkata"
    assert "+05:30" in t_data["iso_timestamp"]

    # Consumer lock blocks household caretaker & elder routes until password unlocked
    blocked = client.get(
        "/api/v1/households/home-1/today",
        headers={"X-Demo-Actor": "mem-1", "X-Consumer-Mode": "locked"},
    )
    assert blocked.status_code == 403

    # Wrong caretaker password returns 401
    bad_pw = client.post(
        "/api/v1/households/home-1/caretaker-unlock",
        json={"passcode": "wrongpass"},
    )
    assert bad_pw.status_code == 401

    # Valid default passcode unlocks caretaker access token
    good_pw = client.post(
        "/api/v1/households/home-1/caretaker-unlock",
        json={"passcode": "care2026"},
    )
    assert good_pw.status_code == 200
    ct_token = good_pw.json()["caretaker_token"]
    assert ct_token.startswith("ct.")

    unlocked = client.get(
        "/api/v1/households/home-1/today",
        headers={
            "X-Demo-Actor": "mem-1",
            "X-Consumer-Mode": "locked",
            "X-Caretaker-Token": ct_token,
        },
    )
    assert unlocked.status_code == 200


def test_elder_self_reminder_and_emergency_lifecycle_and_nvidia_mock(monkeypatch):
    # Older adult can schedule a personal reminder assigned to self, not caregiver tasks
    self_task = client.post(
        "/api/v1/households/home-1/tasks",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "title": "Evening prayer walk",
            "kind": "routine",
            "due_at": "2027-02-01T18:15:00+05:30",
            "owner_id": "mem-3",
        },
    )
    assert self_task.status_code == 201
    assert self_task.json()["owner"]["id"] == "mem-3"

    forbidden_other = client.post(
        "/api/v1/households/home-1/tasks",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "title": "Doctor drive",
            "kind": "appointment",
            "due_at": "2027-02-02T10:00:00+05:30",
            "owner_id": "mem-1",
        },
    )
    assert forbidden_other.status_code == 403

    # Register push token
    tk = client.post(
        "/api/v1/households/home-1/push-tokens",
        headers={"X-Demo-Actor": "mem-1"},
        json={"token": "demo_fcm_token_value_1234567890", "platform": "web"},
    )
    assert tk.status_code == 201
    assert tk.json()["household_id"] == "home-1"

    # Simulated emergency trigger -> ACTIVE -> silence keeps ACTIVE -> acknowledge -> resolve
    emg = client.post(
        "/api/v1/households/home-1/emergencies",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "emergency_type": "fall_detected",
            "reason": "Fall detected in living room",
            "is_simulation": True,
            "latitude": 19.076,
            "longitude": 72.8777,
        },
    )
    assert emg.status_code == 201
    emg_data = emg.json()
    eid = emg_data["id"]
    assert emg_data["status"] == "ACTIVE"
    assert emg_data["is_simulation"] is True
    assert "maps.google.com" in (emg_data["maps_url"] or "")

    # Silencing does NOT resolve emergency
    sil = client.post(
        f"/api/v1/households/home-1/emergencies/{eid}/silence",
        headers={"X-Demo-Actor": "mem-1"},
    )
    assert sil.status_code == 200
    assert sil.json()["status"] == "ACTIVE"
    assert sil.json()["silenced_at"] is not None

    # Acknowledge moves ACTIVE -> ACKNOWLEDGED
    ack = client.post(
        f"/api/v1/households/home-1/emergencies/{eid}/acknowledge",
        headers={"X-Demo-Actor": "mem-1"},
        json={"note": "On my way home"},
    )
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"
    assert ack.json()["acknowledged_by_name"] == "Prajwalit"
    assert ack.json()["response_time_seconds"] is not None

    # Mark as Safe moves ACKNOWLEDGED -> RESOLVED
    res = client.post(
        f"/api/v1/households/home-1/emergencies/{eid}/resolve",
        headers={"X-Demo-Actor": "mem-2"},
        json={"note": "Checked and safe"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "RESOLVED"
    assert res.json()["resolved_by_name"] == "Roshan"
    assert res.json()["resolution_time_seconds"] is not None

    # NVIDIA live chat path test (mocked reply helper)
    from app.services import assistant_service

    monkeypatch.setattr(
        assistant_service,
        "_try_nvidia_reply",
        lambda **_kwargs: ("Please check evening clinic appointment with Roshan at 6:00 PM.", "thinkingmachines/inkling-2-mini"),
    )
    chat_nv = client.post(
        "/api/v1/households/home-1/assistant/chat",
        headers={"X-Demo-Actor": "mem-1"},
        json={
            "message": "What is scheduled next?",
            "language": "en",
            "history": [{"role": "user", "content": "Hi"}],
        },
    )
    assert chat_nv.status_code == 200
    assert chat_nv.json()["provider"] == "nvidia"
    assert chat_nv.json()["model_used"] == "thinkingmachines/inkling-2-mini"

    # WebSocket snapshot & consumer block test
    with client.websocket_connect("/api/v1/ws/households/home-1/emergencies?demo_actor=mem-1") as ws:
        snap = ws.receive_json()
        assert snap["event"] == "snapshot"
        assert len(snap["emergencies"]) == 1
        assert snap["emergencies"][0]["status"] == "RESOLVED"
