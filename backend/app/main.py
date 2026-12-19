from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api.v1.routes import router as v1_router
from app.core.config import get_settings
from app.db.seed import seed_demo_household
from app.db.session import Base, SessionLocal, engine
from app.services.firebase_service import sync_household_to_firestore


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    if get_settings().is_development:
        with SessionLocal() as db:
            seed_demo_household(db)
            sync_household_to_firestore(db, "home-1")
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Elder Care AI · Home Elder Care API",
        version="1.0.0",
        description="Privacy-conscious elder care coordination, verified handovers, encrypted SHA-256 record book, and SOS dispatch.",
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

    @app.get("/health", tags=["system"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()
