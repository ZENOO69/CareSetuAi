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
    assert res.json() == {"status": "healthy"}

    root_res = client.get("/")
    assert root_res.status_code == 200
    assert root_res.json() == {
        "message": "Elder Care AI Backend is running",
        "status": "online",
    }

    fav_res = client.get("/favicon.ico")
    assert fav_res.status_code == 204

def test_handover_accept_and_complete_lifecycle():
    today = client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": "mem-1"})
    assert today.status_code == 200
    groceries = next(item for item in today.json()["items"] if item["id"] == "task-2")
    assert groceries["owner"]["name"] == "Prajwalit"
    assert groceries["version"] == 1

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

    stale = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-2"},
        json={"decision": "accept", "expected_version": 1},
    )
    assert stale.status_code == 409

    accept = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-2"},
        json={"decision": "accept", "expected_version": 2},
    )
    assert accept.status_code == 200
    assert accept.json()["owner"]["name"] == "Roshan"
    assert accept.json()["version"] == 3
    assert accept.json()["pending_handover"] is None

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

    denied = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-3"},
        json={"decision": "accept", "expected_version": 2},
    )
    assert denied.status_code == 403

    decline = client.post(
        f"/api/v1/households/home-1/handovers/{req_id}/response",
        headers={"X-Demo-Actor": "mem-2"},
        json={"decision": "decline", "expected_version": 2},
    )
    assert decline.status_code == 200
    assert decline.json()["owner"]["name"] == "Prajwalit"
    assert decline.json()["version"] == 3
    assert decline.json()["pending_handover"] is None

    cross = client.get("/api/v1/households/other-home/today", headers={"X-Demo-Actor": "mem-1"})
    assert cross.status_code == 404

def test_encrypted_wellness_sha256_record_book_and_sos():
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

    sos_res = client.post(
        "/api/v1/households/home-1/sos",
        headers={"X-Demo-Actor": "mem-3"},
        json={"reason": "Missed evening medicine countdown", "notify_phone": "+919800000099"},
    )
    assert sos_res.status_code == 201
    assert "+919800000099" in sos_res.json()["recipients_summary"]
    assert len(sos_res.json()["sha256_hash"]) == 64

    hist = client.get("/api/v1/households/home-1/history", headers={"X-Demo-Actor": "mem-1"})
    assert hist.status_code == 200
    assert hist.json()["chain_valid"] is True
    assert len(hist.json()["entries"]) >= 3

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

    assert (
        client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": invited_id}).status_code
        == 200
    )

    revoked = client.post(
        f"/api/v1/households/home-1/members/{invited_id}/revoke",
        headers={"X-Demo-Actor": "mem-1"},
    )
    assert revoked.status_code == 200
    assert revoked.json()["active"] is False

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

    with SessionLocal() as db:
        acct = db.scalar(select(UserAccount).where(UserAccount.email == "prajwalit.coord@caresetu.org"))
        assert acct is not None
        assert acct.password_hash != "StrongPassword123"
        assert len(acct.password_salt) == 32

    bad_login = client.post(
        "/api/v1/auth/login",
        json={"email": "prajwalit.coord@caresetu.org", "password": "WrongPassword!"},
    )
    assert bad_login.status_code == 401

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

    blocked = client.get(
        "/api/v1/households/home-1/today",
        headers={"X-Demo-Actor": "mem-1", "X-Consumer-Mode": "locked"},
    )
    assert blocked.status_code == 403

    bad_pw = client.post(
        "/api/v1/households/home-1/caretaker-unlock",
        json={"passcode": "wrongpass"},
    )
    assert bad_pw.status_code == 401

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

def test_elder_readonly_enforcement_and_emergency_lifecycle_and_nvidia_mock(monkeypatch):
    forbidden_self = client.post(
        "/api/v1/households/home-1/tasks",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "title": "Evening prayer walk",
            "kind": "routine",
            "due_at": "2027-02-01T18:15:00+05:30",
            "owner_id": "mem-3",
        },
    )
    assert forbidden_self.status_code == 403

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

    forbidden_profile = client.get("/api/v1/profiles", headers={"X-Demo-Actor": "mem-3"})
    assert forbidden_profile.status_code == 403

    tk = client.post(
        "/api/v1/households/home-1/push-tokens",
        headers={"X-Demo-Actor": "mem-1"},
        json={"token": "demo_fcm_token_value_1234567890", "platform": "web"},
    )
    assert tk.status_code == 201
    assert tk.json()["household_id"] == "home-1"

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
    assert "google.com/maps" in (emg_data["maps_url"] or "")

    sil = client.post(
        f"/api/v1/households/home-1/emergencies/{eid}/silence",
        headers={"X-Demo-Actor": "mem-1"},
    )
    assert sil.status_code == 200
    assert sil.json()["status"] == "ACTIVE"
    assert sil.json()["silenced_at"] is not None

    ack = client.post(
        f"/api/v1/households/home-1/emergencies/{eid}/acknowledge",
        headers={"X-Demo-Actor": "mem-1"},
        json={"note": "On my way home"},
    )
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"
    assert ack.json()["acknowledged_by_name"] == "Prajwalit"
    assert ack.json()["response_time_seconds"] is not None

    res = client.post(
        f"/api/v1/households/home-1/emergencies/{eid}/resolve",
        headers={"X-Demo-Actor": "mem-2"},
        json={"note": "Checked and safe"},
    )
    assert res.status_code == 200
    assert res.json()["status"] == "RESOLVED"
    assert res.json()["resolved_by_name"] == "Roshan"
    assert res.json()["resolution_time_seconds"] is not None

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

    with client.websocket_connect("/api/v1/ws/households/home-1/emergencies?demo_actor=mem-1") as ws:
        snap = ws.receive_json()
        assert snap["event"] == "snapshot"
        assert len(snap["emergencies"]) == 1
        assert snap["emergencies"][0]["status"] == "RESOLVED"


def test_dual_auth_roles_firebase_uid_rbac_and_cross_household_isolation(monkeypatch):
    elder_reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Dadaji Sharma",
            "email": "dadaji.elder@caresetu.org",
            "password": "ElderPassword123",
            "role": "older_adult",
            "organization_name": "Prajwalit & Roshan Home",
            "preferred_language": "hi",
        },
    )
    assert elder_reg.status_code == 201
    elder_token = elder_reg.json()["access_token"]
    elder_headers = {"Authorization": f"Bearer {elder_token}"}

    care_reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Caregiver Ananya",
            "email": "ananya.care@caresetu.org",
            "password": "CarePassword123",
            "role": "caregiver",
            "organization_name": "Prajwalit & Roshan Home",
            "preferred_language": "en",
        },
    )
    assert care_reg.status_code == 201
    care_token = care_reg.json()["access_token"]
    care_headers = {"Authorization": f"Bearer {care_token}"}

    wrong_portal_elder = client.post(
        "/api/v1/auth/login",
        json={
            "email": "dadaji.elder@caresetu.org",
            "password": "ElderPassword123",
            "expected_portal": "caregiver",
        },
    )
    assert wrong_portal_elder.status_code == 403

    wrong_portal_care = client.post(
        "/api/v1/auth/login",
        json={
            "email": "ananya.care@caresetu.org",
            "password": "CarePassword123",
            "expected_portal": "older_adult",
        },
    )
    assert wrong_portal_care.status_code == 403

    ok_elder = client.post(
        "/api/v1/auth/login",
        json={
            "email": "dadaji.elder@caresetu.org",
            "password": "ElderPassword123",
            "expected_portal": "older_adult",
        },
    )
    assert ok_elder.status_code == 200
    assert ok_elder.json()["account"]["role"] == "older_adult"

    elder_today = client.get("/api/v1/households/home-1/today", headers=elder_headers)
    assert elder_today.status_code == 200
    assert elder_today.json()["role"] == "older_adult"

    assert (
        client.post(
            "/api/v1/households/home-1/tasks",
            headers=elder_headers,
            json={
                "title": "Attempted elder edit",
                "kind": "routine",
                "due_at": "2027-02-01T10:00:00+05:30",
                "owner_id": elder_reg.json()["account"]["member_id"],
            },
        ).status_code
        == 403
    )
    assert client.get("/api/v1/households/home-1/history", headers=elder_headers).status_code == 403
    assert (
        client.put(
            "/api/v1/households/home-1/setup",
            headers=elder_headers,
            json={"household_name": "Hacked", "elder_name": "Hacker"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/v1/households/home-1/tasks/task-2/complete",
            headers=elder_headers,
            json={"expected_version": 1},
        ).status_code
        == 403
    )

    elder_chat = client.post(
        "/api/v1/households/home-1/assistant/chat",
        headers=elder_headers,
        json={"message": "What tasks are scheduled today?", "language": "en"},
    )
    assert elder_chat.status_code == 200

    other_household_care = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Outside Caregiver",
            "email": "outside@otherhome.org",
            "password": "OutsidePassword123",
            "role": "caregiver",
            "organization_name": "Other Family",
            "household_id": "home-2",
        },
    )
    assert other_household_care.status_code == 201
    outside_headers = {"Authorization": f"Bearer {other_household_care.json()['access_token']}"}
    assert client.get("/api/v1/households/home-1/today", headers=outside_headers).status_code == 403

    elder_emg = client.post(
        "/api/v1/households/home-1/emergencies",
        headers=elder_headers,
        json={"emergency_type": "manual_sos", "reason": "Elder pressed SOS"},
    )
    assert elder_emg.status_code == 201
    elder_eid = elder_emg.json()["id"]
    assert (
        client.post(
            f"/api/v1/households/home-1/emergencies/{elder_eid}/acknowledge",
            headers=elder_headers,
            json={},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/households/home-1/emergencies/{elder_eid}/resolve",
            headers=outside_headers,
            json={},
        ).status_code
        == 403
    )
    elder_resolve = client.post(
        f"/api/v1/households/home-1/emergencies/{elder_eid}/resolve",
        headers=elder_headers,
        json={"note": "Elder confirmed safe"},
    )
    assert elder_resolve.status_code == 200
    assert elder_resolve.json()["status"] == "RESOLVED"

    created_task = client.post(
        "/api/v1/households/home-1/tasks",
        headers=care_headers,
        json={
            "title": "Morning physiotherapy",
            "kind": "appointment",
            "due_at": "2027-02-01T11:00:00+05:30",
            "owner_id": care_reg.json()["account"]["member_id"],
        },
    )
    assert created_task.status_code == 201

    from app.services import account_service, auth as auth_service

    monkeypatch.setattr(
        auth_service,
        "verify_firebase_jwt",
        lambda _tk: ("fb-uid-elder-99", "dadaji.elder@caresetu.org", "Dadaji Sharma"),
    )
    monkeypatch.setattr(
        account_service,
        "verify_firebase_jwt",
        lambda _tk: ("fb-uid-elder-99", "dadaji.elder@caresetu.org", "Dadaji Sharma"),
    )

    fb_mismatch = client.post(
        "/api/v1/auth/firebase-session",
        headers={"Authorization": "Bearer fake-firebase-jwt"},
        json={"expected_portal": "caregiver", "role": "caregiver"},
    )
    assert fb_mismatch.status_code == 403

    fb_ok = client.post(
        "/api/v1/auth/firebase-session",
        headers={"Authorization": "Bearer fake-firebase-jwt"},
        json={"expected_portal": "older_adult", "role": "caregiver"},
    )
    assert fb_ok.status_code == 200
    assert fb_ok.json()["account"]["role"] == "older_adult"
    assert fb_ok.json()["account"]["firebase_uid"] == "fb-uid-elder-99"

    me_fb = client.get("/api/v1/auth/me", headers={"Authorization": "Bearer fake-firebase-jwt"})
    assert me_fb.status_code == 200
    assert me_fb.json()["role"] == "older_adult"


def test_api_chat_and_live_gps_emergency_endpoints(monkeypatch):
    from app.services import assistant_service

    monkeypatch.setenv("NVIDIA_API_KEY", "nvapi-test-key")
    from app.core.config import get_settings

    get_settings.cache_clear()
    monkeypatch.setattr(
        assistant_service,
        "_try_nvidia_reply",
        lambda **kwargs: (
            f"[{kwargs['language']}] Keep steady morning walks and hydration.",
            "qwen/qwen4-35b-a3b",
        ),
    )

    for lang in ("en", "hi", "mr"):
        chat_res = client.post(
            "/api/chat",
            json={
                "message": "How can I maintain a healthy daily routine?",
                "language": lang,
                "history": [{"role": "user", "content": "Hello"}],
            },
        )
        assert chat_res.status_code == 200
        payload = chat_res.json()
        assert payload["success"] is True
        assert f"[{lang}]" in payload["reply"]
        assert payload["provider"] == "nvidia"

    invalid_chat = client.post("/api/chat", json={"message": ""})
    assert invalid_chat.status_code == 422

    unauth_create = client.post("/api/emergency/create", json={"reason": "Should fail"})
    assert unauth_create.status_code == 401

    created = client.post(
        "/api/emergency/create",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "emergency_type": "manual_sos",
            "reason": "Elder tapped SOS",
            "is_simulation": False,
            "location_consent": True,
        },
    )
    assert created.status_code == 201
    emg = created.json()
    eid = emg["id"]
    assert emg["status"] == "ACTIVE"
    assert emg["location_status"] == "FETCHING"
    assert emg["tracking_url"]
    track_tok = emg["tracking_url"].split("track=")[1]

    duplicate = client.post(
        "/api/emergency/create",
        headers={"X-Demo-Actor": "mem-3"},
        json={"emergency_type": "manual_sos", "reason": "Repeated press", "is_simulation": False},
    )
    assert duplicate.status_code == 201
    assert duplicate.json()["id"] == eid

    caregiver_override = client.post(
        f"/api/emergency/{eid}/location",
        headers={"X-Demo-Actor": "mem-1"},
        json={
            "latitude": 18.52,
            "longitude": 73.85,
            "accuracy": 12.0,
            "location_status": "LIVE",
            "location_timestamp": "2026-12-20T05:00:00+05:30",
        },
    )
    assert caregiver_override.status_code == 403

    gps_ok = client.post(
        f"/api/emergency/{eid}/location",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "latitude": 19.07609,
            "longitude": 72.877426,
            "accuracy": 14.5,
            "speed": 0.5,
            "heading": 90.0,
            "address": "Dadar West, Mumbai",
            "location_status": "LIVE",
            "location_timestamp": "2026-12-20T05:05:00+05:30",
        },
    )
    assert gps_ok.status_code == 200
    assert gps_ok.json()["location_status"] == "LIVE"
    assert "maps/search/?api=1&query=19.076090,72.877426" in (gps_ok.json()["maps_url"] or "")
    assert "maps/dir/?api=1&destination=19.076090,72.877426" in (gps_ok.json()["navigation_url"] or "")

    older_gps = client.post(
        f"/api/emergency/{eid}/location",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "latitude": 19.01,
            "longitude": 72.81,
            "location_status": "LIVE",
            "location_timestamp": "2026-12-20T05:01:00+05:30",
        },
    )
    assert older_gps.status_code == 409

    tracked = client.get(f"/api/emergency/{eid}?track={track_tok}")
    assert tracked.status_code == 200
    assert tracked.json()["address"] == "Dadar West, Mumbai"

    responding = client.post(
        f"/api/emergency/{eid}/respond",
        headers={"X-Demo-Actor": "mem-1"},
        json={"note": "Heading over now"},
    )
    assert responding.status_code == 200
    assert responding.json()["status"] == "HELP_ON_THE_WAY"
    assert responding.json()["responding_by_name"] == "Prajwalit"

    stopped = client.post(
        f"/api/emergency/{eid}/stop-sharing",
        headers={"X-Demo-Actor": "mem-3"},
    )
    assert stopped.status_code == 200
    assert stopped.json()["location_sharing_active"] is False
    assert stopped.json()["location_status"] == "STOPPED"

    gps_after_stop = client.post(
        f"/api/emergency/{eid}/location",
        headers={"X-Demo-Actor": "mem-3"},
        json={
            "latitude": 19.08,
            "longitude": 72.88,
            "location_status": "LIVE",
            "location_timestamp": "2026-12-20T05:06:00+05:30",
        },
    )
    assert gps_after_stop.status_code == 409

    cancelled = client.post(
        f"/api/emergency/{eid}/cancel",
        headers={"X-Demo-Actor": "mem-3"},
        json={"note": "Accidental press"},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "CANCELLED"

    expired_link = client.get(f"/api/emergency/{eid}?track={track_tok}")
    assert expired_link.status_code == 403

    get_settings.cache_clear()


def test_chat_get_status_endpoint():
    res = client.get("/api/chat")
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "online"
    assert body["endpoint"] == "/api/chat"


def test_database_url_normalization_and_ssl():
    from app.core.config import is_remote_postgres_url, normalize_database_url
    from app.db.session import build_engine

    pg_internal = normalize_database_url("postgres://u:p@dpg-demo-a/eldercare")
    assert pg_internal == "postgresql+psycopg://u:p@dpg-demo-a/eldercare"
    assert normalize_database_url("postgresql://u:p@localhost:5432/db") == "postgresql+psycopg://u:p@localhost:5432/db"
    assert normalize_database_url("") == "sqlite:///./caresetu.db"

    assert is_remote_postgres_url(pg_internal) is True
    assert is_remote_postgres_url("postgresql+psycopg://u:p@localhost:5432/db") is False
    assert is_remote_postgres_url("sqlite:///./caresetu.db") is False

    pg_engine = build_engine("postgres://u:p@dpg-demo-a.singapore-postgres.render.com/eldercare")
    try:
        assert pg_engine.dialect.name == "postgresql"
        assert pg_engine.dialect.driver == "psycopg"
    finally:
        pg_engine.dispose()


def test_production_security_guards_and_passcode(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CARE_ENCRYPTION_KEY", os.environ["CARE_ENCRYPTION_KEY"])
    monkeypatch.setenv("CARETAKER_ACCESS_CODE", "care2026")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://elder-care-ai-web.onrender.com")
    get_settings.cache_clear()
    try:
        settings = get_settings()
        assert settings.is_development is False
        assert settings.allow_demo_auth is False
        with pytest.raises(RuntimeError, match="CARETAKER_ACCESS_CODE"):
            settings.validate_startup()

        demo_blocked = client.get("/api/v1/households/home-1/today", headers={"X-Demo-Actor": "mem-1"})
        assert demo_blocked.status_code == 401

        unlock_blocked = client.post(
            "/api/v1/households/home-1/caretaker-unlock",
            json={"passcode": "care2026"},
        )
        assert unlock_blocked.status_code == 503

        monkeypatch.setenv("CARETAKER_ACCESS_CODE", "ProdSecret99!")
        get_settings.cache_clear()
        settings_ok = get_settings()
        settings_ok.validate_startup()

        unlock_ok = client.post(
            "/api/v1/households/home-1/caretaker-unlock",
            json={"passcode": "ProdSecret99!"},
        )
        assert unlock_ok.status_code == 200
        assert unlock_ok.json()["unlocked"] is True
    finally:
        get_settings.cache_clear()


def test_restore_active_escalations_recovery_skips_expired_and_restarts_pending(monkeypatch):
    from datetime import timedelta
    from app.db.models import EmergencyAlert
    from app.services import emergency_service
    from app.services.time_service import get_india_now

    now_dt, _ = get_india_now(sync_google=False)
    expired_id = "emg-expired-001"
    active_id = "emg-active-002"

    with SessionLocal() as db:
        db.add(
            EmergencyAlert(
                id=expired_id,
                household_id="home-1",
                elderly_person_id="mem-3",
                elderly_person_name="Dadaji",
                triggered_by_id="mem-3",
                triggered_by_name="Dadaji",
                emergency_type="manual_sos",
                severity="critical",
                is_simulation=False,
                reason="Old incident",
                location_label="Mumbai",
                location_status="LIVE",
                location_sharing_active=True,
                status="ACTIVE",
                escalation_stage=2,
                escalation_log="[]",
                notification_status="{}",
                assigned_caregivers="[]",
                expires_at=(now_dt - timedelta(minutes=10)).isoformat(timespec="seconds"),
                updated_at=now_dt.isoformat(timespec="seconds"),
                sha256_hash="0" * 64,
                created_at=(now_dt - timedelta(hours=5)).isoformat(timespec="seconds"),
            )
        )
        db.add(
            EmergencyAlert(
                id=active_id,
                household_id="home-1",
                elderly_person_id="mem-3",
                elderly_person_name="Dadaji",
                triggered_by_id="mem-3",
                triggered_by_name="Dadaji",
                emergency_type="manual_sos",
                severity="critical",
                is_simulation=False,
                reason="Active incident",
                location_label="Mumbai",
                location_status="FETCHING",
                location_sharing_active=True,
                status="ACTIVE",
                escalation_stage=2,
                escalation_log="[]",
                notification_status="{}",
                assigned_caregivers="[]",
                expires_at=(now_dt + timedelta(hours=3)).isoformat(timespec="seconds"),
                updated_at=now_dt.isoformat(timespec="seconds"),
                sha256_hash="1" * 64,
                created_at=(now_dt - timedelta(seconds=40)).isoformat(timespec="seconds"),
            )
        )
        db.commit()

    spawned: list[str] = []
    monkeypatch.setattr(emergency_service, "_start_escalation", lambda eid: spawned.append(eid))
    emergency_service.restore_active_escalations()

    assert spawned == [active_id]
    with SessionLocal() as db:
        exp_row = db.get(EmergencyAlert, expired_id)
        assert exp_row is not None
        assert exp_row.location_sharing_active is False
        assert exp_row.location_status == "STOPPED"

    assert emergency_service._remaining_delay_seconds(
        (now_dt - timedelta(seconds=40)).isoformat(timespec="seconds"),
        30.0,
        now_dt,
    ) == 0.0
    rem = emergency_service._remaining_delay_seconds(
        (now_dt - timedelta(seconds=40)).isoformat(timespec="seconds"),
        60.0,
        now_dt,
    )
    assert 18.0 <= rem <= 22.0


def test_twilio_sms_and_escalation_dispatch(monkeypatch):
    import asyncio
    from types import SimpleNamespace
    from app.services import emergency_service
    from app.core.config import get_settings

    posted_sync: list[tuple[str, dict]] = []
    posted_async: list[tuple[str, dict]] = []

    class FakeSyncClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def post(self, url, data=None):
            posted_sync.append((url, dict(data or {})))
            status = 201 if "+919800000001" in str((data or {}).get("To")) else 400
            return SimpleNamespace(status_code=status)

    class FakeAsyncClient:
        def __init__(self, **_kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *_args):
            return False

        async def post(self, url, data=None):
            posted_async.append((url, dict(data or {})))
            return SimpleNamespace(status_code=201)

    monkeypatch.setenv("TWILIO_ACCOUNT_SID", "AC00000000000000000000000000000001")
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "test_auth_token_value")
    monkeypatch.setenv("TWILIO_FROM_NUMBER", "+15005550006")
    monkeypatch.setattr(emergency_service.httpx, "Client", FakeSyncClient)
    monkeypatch.setattr(emergency_service.httpx, "AsyncClient", FakeAsyncClient)
    get_settings.cache_clear()
    try:
        status_partial = emergency_service._send_single_initial_twilio_sms(
            ["+919800000001", "+919800000002"],
            "EMERGENCY SOS - ELDER CARE AI",
        )
        assert status_partial == "partial:1/2"
        assert len(posted_sync) == 2
        assert posted_sync[0][1]["From"] == "+15005550006"

        logs, stage3_status = asyncio.run(
            emergency_service._send_twilio_alerts(
                ["+919800000001"],
                "Dadaji",
                "Fall detected",
                "https://www.google.com/maps/search/?api=1&query=19.076090,72.877426",
            )
        )
        assert stage3_status == "sent"
        assert len(posted_async) == 2
        assert any("Confirmed fallback SMS" in line for line in logs)
        assert any("Confirmed emergency call" in line for line in logs)
    finally:
        get_settings.cache_clear()


def test_nvidia_timeout_falls_back_to_secondary_model(monkeypatch):
    from types import SimpleNamespace
    import httpx
    from app.services import assistant_service
    from app.core.config import get_settings

    attempted_models: list[str] = []

    class TimeoutFallbackClient:
        def __init__(self, **_kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return False

        def post(self, _url, headers=None, json=None):
            del headers
            model = str((json or {}).get("model") or "")
            attempted_models.append(model)
            if model == "thinkingmachines/inkling-2-mini":
                raise httpx.ReadTimeout("Primary model timed out")
            return SimpleNamespace(
                status_code=200,
                json=lambda: {
                    "choices": [
                        {
                            "message": {
                                "content": "Drink warm water regularly, take scheduled medicines on time, and rest comfortably."
                            }
                        }
                    ]
                },
            )

    monkeypatch.setenv("NVIDIA_API_KEY", "nvapi-test-key")
    monkeypatch.setenv("NVIDIA_MODEL", "thinkingmachines/inkling-2-mini")
    monkeypatch.setattr(assistant_service.httpx, "Client", TimeoutFallbackClient)
    get_settings.cache_clear()
    try:
        res = client.post(
            "/api/chat",
            json={"message": "How can an elderly person maintain a healthy daily routine?", "language": "en"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["success"] is True
        assert body["model_used"] == "qwen/qwen4-35b-a3b"
        assert attempted_models == ["thinkingmachines/inkling-2-mini", "qwen/qwen4-35b-a3b"]
    finally:
        get_settings.cache_clear()


def test_production_register_with_fk_enforcement_and_401_before_404(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CARE_ENCRYPTION_KEY", os.environ["CARE_ENCRYPTION_KEY"])
    monkeypatch.setenv("CARETAKER_ACCESS_CODE", "ProdSecret99!")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://elder-care-ai-web.onrender.com")
    get_settings.cache_clear()
    try:
        missing_hh = client.get(
            "/api/v1/households/nonexistent-home-999/today",
            headers={"X-Demo-Actor": "mem-1"},
        )
        assert missing_hh.status_code == 401

        reg = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "PG FK Caregiver",
                "email": "pg.fk.caregiver@example.com",
                "password": "StrongPassword123",
                "role": "caregiver",
                "organization_name": "PG Verification Home",
                "preferred_language": "en",
            },
        )
        assert reg.status_code == 201
        data = reg.json()
        assert data["account"]["household_id"].startswith("home-")
        assert data["access_token"]
    finally:
        get_settings.cache_clear()


def test_caretaker_to_consumer_task_crud_ws_sync_and_rbac(monkeypatch):
    from fastapi.testclient import TestClient as LiveClient
    from app.core.config import get_settings
    from app.main import app as fastapi_app

    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("CARE_ENCRYPTION_KEY", os.environ["CARE_ENCRYPTION_KEY"])
    monkeypatch.setenv("CARETAKER_ACCESS_CODE", "ProdSyncSecret99!")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://elder-care-ai-web.onrender.com")
    get_settings.cache_clear()
    try:
        with LiveClient(fastapi_app) as live_client:
            cg_reg = live_client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Sync Caregiver",
                    "email": "sync.cg@family.org",
                    "password": "StrongPassword123",
                    "role": "caregiver",
                    "organization_name": "Sharma Sync Home",
                    "preferred_language": "en",
                },
            )
            assert cg_reg.status_code == 201
            cg_data = cg_reg.json()
            hh_id = cg_data["account"]["household_id"]
            cg_headers = {"Authorization": f"Bearer {cg_data['access_token']}"}

            invited = live_client.post(
                f"/api/v1/households/{hh_id}/members",
                headers=cg_headers,
                json={
                    "name": "Ramesh Elder",
                    "email": "ramesh.sync@family.org",
                    "role": "older_adult",
                },
            )
            assert invited.status_code == 201
            invited_id = invited.json()["id"]

            elder_reg = live_client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Ramesh Elder",
                    "email": "ramesh.sync@family.org",
                    "password": "StrongPassword123",
                    "role": "older_adult",
                    "organization_name": "Ignored Home Name",
                    "preferred_language": "en",
                },
            )
            assert elder_reg.status_code == 201
            elder_data = elder_reg.json()
            assert elder_data["account"]["household_id"] == hh_id
            assert elder_data["account"]["member_id"] == invited_id
            elder_token = elder_data["access_token"]
            elder_headers = {"Authorization": f"Bearer {elder_token}"}

            other_reg = live_client.post(
                "/api/v1/auth/register",
                json={
                    "full_name": "Unrelated Elder",
                    "email": "unrelated.sync@family.org",
                    "password": "StrongPassword123",
                    "role": "older_adult",
                    "organization_name": "Other Home",
                    "preferred_language": "en",
                },
            )
            assert other_reg.status_code == 201
            other_headers = {"Authorization": f"Bearer {other_reg.json()['access_token']}"}

            with live_client.websocket_connect(
                f"/api/v1/ws/households/{hh_id}/emergencies?token={elder_token}"
            ) as elder_ws:
                snap = elder_ws.receive_json()
                assert snap["event"] == "snapshot"

                created = live_client.post(
                    f"/api/v1/households/{hh_id}/tasks",
                    headers=cg_headers,
                    json={
                        "title": "Morning Walk",
                        "description": "Complete morning walk",
                        "kind": "routine",
                        "priority": "high",
                        "due_at": "2026-12-20T09:30:00+05:30",
                        "owner_id": invited_id,
                        "consumer_id": invited_id,
                    },
                )
                assert created.status_code == 201
                task_id = created.json()["id"]
                assert created.json()["consumer"]["id"] == invited_id
                assert created.json()["created_by"]["id"] == cg_data["account"]["member_id"]
                assert created.json()["priority"] == "high"
                assert created.json()["description"] == "Complete morning walk"

                ws_evt1 = elder_ws.receive_json()
                assert ws_evt1["event"] == "schedule.updated"
                assert ws_evt1["task_id"] == task_id

                elder_view1 = live_client.get(f"/api/v1/households/{hh_id}/today", headers=elder_headers)
                assert elder_view1.status_code == 200
                assert any(item["title"] == "Morning Walk" for item in elder_view1.json()["items"])

                assert (
                    live_client.get(f"/api/v1/households/{hh_id}/today", headers=other_headers).status_code
                    == 403
                )

                updated = live_client.patch(
                    f"/api/v1/households/{hh_id}/tasks/{task_id}",
                    headers=cg_headers,
                    json={
                        "expected_version": 1,
                        "title": "Evening Walk",
                        "priority": "urgent",
                        "due_at": "2026-12-21T18:30:00+05:30",
                    },
                )
                assert updated.status_code == 200
                assert updated.json()["title"] == "Evening Walk"
                assert updated.json()["priority"] == "urgent"
                assert updated.json()["version"] == 2

                ws_evt2 = elder_ws.receive_json()
                assert ws_evt2["event"] == "schedule.updated"

                stale_patch = live_client.patch(
                    f"/api/v1/households/{hh_id}/tasks/{task_id}",
                    headers=cg_headers,
                    json={"expected_version": 1, "title": "Stale Title"},
                )
                assert stale_patch.status_code == 409

                elder_edit_blocked = live_client.patch(
                    f"/api/v1/households/{hh_id}/tasks/{task_id}",
                    headers=elder_headers,
                    json={"expected_version": 2, "title": "Elder Hacked Title"},
                )
                assert elder_edit_blocked.status_code == 403

                elder_done = live_client.post(
                    f"/api/v1/households/{hh_id}/tasks/{task_id}/complete",
                    headers=elder_headers,
                    json={"expected_version": 2},
                )
                assert elder_done.status_code == 200
                assert elder_done.json()["status"] == "done"
                assert elder_done.json()["version"] == 3

                ws_evt3 = elder_ws.receive_json()
                assert ws_evt3["event"] == "schedule.updated"

                caregiver_only = live_client.post(
                    f"/api/v1/households/{hh_id}/tasks",
                    headers=cg_headers,
                    json={
                        "title": "Pharmacy Pickup",
                        "kind": "household",
                        "due_at": "2026-12-20T12:00:00+05:30",
                        "owner_id": cg_data["account"]["member_id"],
                        "consumer_id": cg_data["account"]["member_id"],
                    },
                )
                assert caregiver_only.status_code == 201
                cg_only_id = caregiver_only.json()["id"]
                assert (
                    live_client.post(
                        f"/api/v1/households/{hh_id}/tasks/{cg_only_id}/complete",
                        headers=elder_headers,
                        json={"expected_version": 1},
                    ).status_code
                    == 403
                )

                assert (
                    live_client.delete(
                        f"/api/v1/households/{hh_id}/tasks/{task_id}",
                        headers=elder_headers,
                    ).status_code
                    == 403
                )
                deleted = live_client.delete(
                    f"/api/v1/households/{hh_id}/tasks/{task_id}",
                    headers=cg_headers,
                )
                assert deleted.status_code == 200
                assert deleted.json()["deleted"] is True

                elder_after = live_client.get(f"/api/v1/households/{hh_id}/today", headers=elder_headers)
                assert all(item["id"] != task_id for item in elder_after.json()["items"])
    finally:
        get_settings.cache_clear()






