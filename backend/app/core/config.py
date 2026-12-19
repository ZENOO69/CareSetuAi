from functools import lru_cache
from pathlib import Path
from cryptography.fernet import Fernet
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(_BACKEND_ENV_FILE),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:4173"
    database_url: str = "sqlite:///./caresetu.db"
    care_encryption_key: str = ""

    firebase_project_id: str = ""
    google_application_credentials: str = ""

    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    default_emergency_authority_phone: str = ""

    @property
    def is_development(self) -> bool:
        return self.app_env.lower() in {"dev", "development", "test"}

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.allowed_origins.split(",") if origin.strip()]

    @property
    def resolved_encryption_key(self) -> bytes:
        key = self.care_encryption_key.strip()
        is_placeholder = key.startswith(("PASTE_", "your-", "REPLACE_"))
        if key and not is_placeholder:
            return key.encode("utf-8")
        if not self.is_development:
            raise RuntimeError("CARE_ENCRYPTION_KEY must be set outside development.")
        return _DEV_FALLBACK_FERNET_KEY

    @property
    def twilio_configured(self) -> bool:
        return bool(
            self.twilio_account_sid.strip()
            and self.twilio_auth_token.strip()
            and self.twilio_from_number.strip()
        )


_DEV_FALLBACK_FERNET_KEY = Fernet.generate_key()


@lru_cache
def get_settings() -> Settings:
    return Settings()
