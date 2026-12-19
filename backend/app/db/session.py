from collections.abc import Generator
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker
from app.core.config import get_settings, is_remote_postgres_url, normalize_database_url

class Base(DeclarativeBase):
    pass

def build_engine(database_url: str):
    resolved_url = normalize_database_url(database_url)
    if resolved_url.startswith("sqlite"):
        return create_engine(
            resolved_url,
            connect_args={"check_same_thread": False},
            future=True,
        )
    connect_args: dict[str, str] = {}
    if is_remote_postgres_url(resolved_url) and "sslmode=" not in resolved_url:
        connect_args["sslmode"] = "require"
    return create_engine(
        resolved_url,
        connect_args=connect_args,
        pool_pre_ping=True,
        pool_recycle=300,
        future=True,
    )

engine = build_engine(get_settings().resolved_database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

