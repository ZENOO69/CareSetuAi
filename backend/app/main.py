import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from app.api.chat_routes import chat_router
from app.api.emergency_routes import emergency_router
from app.api.v1.routes import router as v1_router
from app.core.config import get_settings
from app.db.seed import seed_demo_household
from app.db.session import Base, SessionLocal, engine
from app.services import emergency_service
from app.services.firebase_service import sync_household_to_firestore

def _ensure_additive_columns() -> None:
    with engine.begin() as conn:
        dialect = engine.dialect.name
        if dialect != "sqlite":
            return
        household_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(households)")).fetchall()}
        household_additions = {
            "address_label": "ALTER TABLE households ADD COLUMN address_label VARCHAR(240)",
            "latitude": "ALTER TABLE households ADD COLUMN latitude FLOAT",
            "longitude": "ALTER TABLE households ADD COLUMN longitude FLOAT",
            "caretaker_passcode_hash": "ALTER TABLE households ADD COLUMN caretaker_passcode_hash VARCHAR(128)",
            "caretaker_passcode_salt": "ALTER TABLE households ADD COLUMN caretaker_passcode_salt VARCHAR(64)",
        }
        for col, ddl in household_additions.items():
            if col not in household_cols:
                conn.execute(text(ddl))

        profile_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(care_profiles)")).fetchall()}
        profile_additions = {
            "age": "ALTER TABLE care_profiles ADD COLUMN age INTEGER",
            "blood_group": "ALTER TABLE care_profiles ADD COLUMN blood_group VARCHAR(16)",
            "allergies": "ALTER TABLE care_profiles ADD COLUMN allergies VARCHAR(300)",
            "medical_conditions": "ALTER TABLE care_profiles ADD COLUMN medical_conditions VARCHAR(400)",
            "share_medical_in_sos": "ALTER TABLE care_profiles ADD COLUMN share_medical_in_sos BOOLEAN NOT NULL DEFAULT 0",
        }
        for col, ddl in profile_additions.items():
            if col not in profile_cols:
                conn.execute(text(ddl))

        emg_cols = {row[1] for row in conn.execute(text("PRAGMA table_info(emergency_alerts)")).fetchall()}
        emg_additions = {
            "severity": "ALTER TABLE emergency_alerts ADD COLUMN severity VARCHAR(24) NOT NULL DEFAULT 'critical'",
            "accuracy": "ALTER TABLE emergency_alerts ADD COLUMN accuracy FLOAT",
            "speed": "ALTER TABLE emergency_alerts ADD COLUMN speed FLOAT",
            "heading": "ALTER TABLE emergency_alerts ADD COLUMN heading FLOAT",
            "address": "ALTER TABLE emergency_alerts ADD COLUMN address VARCHAR(300)",
            "location_status": "ALTER TABLE emergency_alerts ADD COLUMN location_status VARCHAR(32) NOT NULL DEFAULT 'FETCHING'",
            "location_timestamp": "ALTER TABLE emergency_alerts ADD COLUMN location_timestamp VARCHAR(40)",
            "location_sharing_active": "ALTER TABLE emergency_alerts ADD COLUMN location_sharing_active BOOLEAN NOT NULL DEFAULT 1",
            "assigned_caregivers": "ALTER TABLE emergency_alerts ADD COLUMN assigned_caregivers TEXT NOT NULL DEFAULT '[]'",
            "notification_status": "ALTER TABLE emergency_alerts ADD COLUMN notification_status TEXT NOT NULL DEFAULT '{}'",
            "responding_by_id": "ALTER TABLE emergency_alerts ADD COLUMN responding_by_id VARCHAR(64)",
            "responding_by_name": "ALTER TABLE emergency_alerts ADD COLUMN responding_by_name VARCHAR(100)",
            "responding_at": "ALTER TABLE emergency_alerts ADD COLUMN responding_at VARCHAR(40)",
            "cancelled_by_name": "ALTER TABLE emergency_alerts ADD COLUMN cancelled_by_name VARCHAR(100)",
            "cancelled_at": "ALTER TABLE emergency_alerts ADD COLUMN cancelled_at VARCHAR(40)",
            "tracking_token": "ALTER TABLE emergency_alerts ADD COLUMN tracking_token VARCHAR(128)",
            "expires_at": "ALTER TABLE emergency_alerts ADD COLUMN expires_at VARCHAR(40)",
            "updated_at": "ALTER TABLE emergency_alerts ADD COLUMN updated_at VARCHAR(40) NOT NULL DEFAULT ''",
        }
        for col, ddl in emg_additions.items():
            if col not in emg_cols:
                conn.execute(text(ddl))

@asynccontextmanager
async def lifespan(_app: FastAPI):
    emergency_service.set_main_event_loop(asyncio.get_running_loop())
    Base.metadata.create_all(bind=engine)
    _ensure_additive_columns()
    if get_settings().is_development:
        with SessionLocal() as db:
            seed_demo_household(db)
            sync_household_to_firestore(db, "home-1")
        emergency_service.restore_active_escalations()
    try:
        yield
    finally:
        emergency_service.shutdown_all_escalations()
        emergency_service.set_main_event_loop(None)

def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Elder Care AI · Home Elder Care API",
        version="1.0.0",
        description="Privacy-conscious elder care coordination, verified handovers, encrypted SHA-256 record book, and real-time SOS dispatch.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Demo-Actor",
            "X-Consumer-Mode",
            "X-Caretaker-Token",
        ],
    )
    app.include_router(v1_router)
    app.include_router(chat_router)
    app.include_router(emergency_router)

    @app.get("/", tags=["system"])
    def root() -> dict[str, str]:
        return {
            "message": "Elder Care AI Backend is running",
            "status": "online",
        }

    @app.get("/favicon.ico", include_in_schema=False)
    def favicon() -> Response:
        return Response(status_code=204)

    @app.get("/health", tags=["system"])
    def health() -> dict[str, str]:
        return {"status": "healthy"}

    return app

app = create_app()

