import base64
import hashlib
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
    allowed_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://127.0.0.1:4173"
    database_url: str = "sqlite:///./caresetu.db"
    care_encryption_key: str = ""

    firebase_project_id: str = ""
    google_application_credentials: str = ""
    firebase_service_account_json: str = ""
    public_frontend_url: str = ""

    sos_webhook_url: str = ""
    default_emergency_authority_phone: str = ""
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    nvidia_api_key: str = ""
    nvidia_base_url: str = "https://integrate.api.nvidia.com/v1"
    nvidia_model: str = "qwen/qwen4-35b-a3b"

    caretaker_access_code: str = "care2026"

    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""

    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""

    @property
    def nvidia_configured(self) -> bool:
        key = self.nvidia_api_key.strip()
        return bool(key and not key.startswith(("your-", "PASTE_", "REPLACE_")))

    @property
    def twilio_configured(self) -> bool:
        return bool(
            self.twilio_account_sid.strip()
            and self.twilio_auth_token.strip()
            and self.twilio_from_number.strip()
        )

    @property
    def smtp_configured(self) -> bool:
        return bool(self.smtp_host.strip() and self.smtp_from_email.strip())

    @property
    def is_development(self) -> bool:
        return self.app_env.lower() in {"dev", "development", "test"}

    @property
    def cors_origins(self) -> list[str]:
        origins = [
            origin.strip().rstrip("/")
            for origin in self.allowed_origins.split(",")
            if origin.strip()
        ]
        if not self.is_development:
            origins = [origin for origin in origins if origin != "*"]
        if self.public_frontend_url.strip():
            clean_public = self.public_frontend_url.strip().rstrip("/")
            if clean_public and clean_public != "*" and clean_public not in origins:
                origins.append(clean_public)
        return origins

    @property
    def resolved_encryption_key(self) -> bytes:
        key = self.care_encryption_key.strip()
        is_placeholder = key.startswith(("PASTE_", "your-", "REPLACE_"))
        if key and not is_placeholder:
            raw = key.encode("utf-8")
            try:
                Fernet(raw)
                return raw
            except Exception:
                return base64.urlsafe_b64encode(hashlib.sha256(raw).digest())
        if not self.is_development:
            raise RuntimeError("CARE_ENCRYPTION_KEY must be set outside development.")
        return _DEV_FALLBACK_FERNET_KEY

    @property
    def sos_webhook_configured(self) -> bool:
        return bool(self.sos_webhook_url.strip())

_DEV_FALLBACK_FERNET_KEY = Fernet.generate_key()

@lru_cache
def get_settings() -> Settings:
    return Settings()

