import asyncio
from contextlib import asynccontextmanager
from fastapi import FastAPI, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import text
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
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(households)")).fetchall()}
        additions = {
            "address_label": "ALTER TABLE households ADD COLUMN address_label VARCHAR(240)",
            "latitude": "ALTER TABLE households ADD COLUMN latitude FLOAT",
            "longitude": "ALTER TABLE households ADD COLUMN longitude FLOAT",
            "caretaker_passcode_hash": "ALTER TABLE households ADD COLUMN caretaker_passcode_hash VARCHAR(128)",
            "caretaker_passcode_salt": "ALTER TABLE households ADD COLUMN caretaker_passcode_salt VARCHAR(64)",
        }
        for col, ddl in additions.items():
            if col not in cols:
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
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(v1_router)

    @app.get("/", include_in_schema=False)
    def root() -> RedirectResponse:
        return RedirectResponse(url="/docs")

    @app.get("/favicon.ico", include_in_schema=False)
    def favicon() -> Response:
        return Response(status_code=204)

    @app.get("/health", tags=["system"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app

app = create_app()

