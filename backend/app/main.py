import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import inspect as sa_inspect, text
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
        if dialect not in {"sqlite", "postgresql"}:
            return
        inspector = sa_inspect(conn)
        bool_false = "false" if dialect == "postgresql" else "0"
        bool_true = "true" if dialect == "postgresql" else "1"
        if_not_exists = "IF NOT EXISTS " if dialect == "postgresql" else ""
        table_additions: dict[str, dict[str, str]] = {
            "households": {
                "address_label": "VARCHAR(240)",
                "latitude": "FLOAT",
                "longitude": "FLOAT",
                "caretaker_passcode_hash": "VARCHAR(128)",
                "caretaker_passcode_salt": "VARCHAR(64)",
            },
            "household_members": {
                "email": "VARCHAR(180)",
            },
            "tasks": {
                "description": "TEXT",
                "priority": "VARCHAR(16) NOT NULL DEFAULT 'medium'",
                "created_by_id": "VARCHAR(64)",
                "consumer_id": "VARCHAR(64)",
                "created_at": "VARCHAR(40) NOT NULL DEFAULT ''",
                "updated_at": "VARCHAR(40) NOT NULL DEFAULT ''",
            },
            "care_profiles": {
                "age": "INTEGER",
                "blood_group": "VARCHAR(16)",
                "allergies": "VARCHAR(300)",
                "medical_conditions": "VARCHAR(400)",
                "share_medical_in_sos": f"BOOLEAN NOT NULL DEFAULT {bool_false}",
            },
            "emergency_alerts": {
                "severity": "VARCHAR(24) NOT NULL DEFAULT 'critical'",
                "accuracy": "FLOAT",
                "speed": "FLOAT",
                "heading": "FLOAT",
                "address": "VARCHAR(300)",
                "location_status": "VARCHAR(32) NOT NULL DEFAULT 'FETCHING'",
                "location_timestamp": "VARCHAR(40)",
                "location_sharing_active": f"BOOLEAN NOT NULL DEFAULT {bool_true}",
                "assigned_caregivers": "TEXT NOT NULL DEFAULT '[]'",
                "notification_status": "TEXT NOT NULL DEFAULT '{}'",
                "responding_by_id": "VARCHAR(64)",
                "responding_by_name": "VARCHAR(100)",
                "responding_at": "VARCHAR(40)",
                "cancelled_by_name": "VARCHAR(100)",
                "cancelled_at": "VARCHAR(40)",
                "tracking_token": "VARCHAR(128)",
                "expires_at": "VARCHAR(40)",
                "updated_at": "VARCHAR(40) NOT NULL DEFAULT ''",
            },
        }
        for table_name, columns in table_additions.items():
            if not inspector.has_table(table_name):
                continue
            existing = {col["name"] for col in inspector.get_columns(table_name)}
            for col_name, col_def in columns.items():
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {if_not_exists}{col_name} {col_def}"))

@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    settings.validate_startup()
    emergency_service.set_main_event_loop(asyncio.get_running_loop())
    Base.metadata.create_all(bind=engine)
    _ensure_additive_columns()
    if settings.is_development:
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

