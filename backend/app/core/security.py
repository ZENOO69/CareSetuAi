import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any
from cryptography.fernet import Fernet, InvalidToken
from app.core.config import get_settings


def _get_fernet() -> Fernet:
    return Fernet(get_settings().resolved_encryption_key)


def encrypt_json(payload: dict[str, Any]) -> str:
    serialized = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return _get_fernet().encrypt(serialized).decode("utf-8")


def decrypt_json(token: str) -> dict[str, Any]:
    try:
        raw = _get_fernet().decrypt(token.encode("utf-8"))
        return json.loads(raw.decode("utf-8"))
    except (InvalidToken, json.JSONDecodeError):
        return {"error": "Unable to decrypt payload with current key"}


def encrypt_text(text: str) -> str:
    return _get_fernet().encrypt(text.encode("utf-8")).decode("utf-8")


def decrypt_text(token: str) -> str:
    try:
        return _get_fernet().decrypt(token.encode("utf-8")).decode("utf-8")
    except InvalidToken:
        return "[encrypted with different key]"


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    """Hash password with PBKDF2-HMAC-SHA256 and a random 16-byte salt."""
    salt = bytes.fromhex(salt_hex) if salt_hex else os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return digest.hex(), salt.hex()


def verify_password(password: str, expected_hash_hex: str, salt_hex: str) -> bool:
    computed_hash, _ = hash_password(password, salt_hex)
    return hmac.compare_digest(computed_hash, expected_hash_hex)


def _session_secret() -> bytes:
    return hashlib.sha256(get_settings().resolved_encryption_key + b":session").digest()


def create_session_token(account_id: str, household_id: str, role: str, ttl_seconds: int = 86_400) -> str:
    payload = {
        "sub": account_id,
        "hid": household_id,
        "role": role,
        "exp": int(time.time()) + ttl_seconds,
    }
    encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("utf-8")
    sig = hmac.new(_session_secret(), encoded.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"cs.{encoded}.{sig}"


def verify_session_token(token: str) -> dict[str, Any] | None:
    if not token.startswith("cs."):
        return None
    parts = token.split(".", 2)
    if len(parts) != 3:
        return None
    _, encoded, sig = parts
    expected_sig = hmac.new(_session_secret(), encoded.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None
    try:
        padded = encoded + "=" * (-len(encoded) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def create_caretaker_token(household_id: str, actor_id: str, ttl_seconds: int = 14_400) -> str:
    payload = {
        "sub": actor_id,
        "hid": household_id,
        "scope": "caretaker_vault",
        "exp": int(time.time()) + ttl_seconds,
    }
    encoded = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("utf-8")
    sig = hmac.new(_session_secret(), encoded.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"ct.{encoded}.{sig}"


def verify_caretaker_token(token: str | None, household_id: str) -> dict[str, Any] | None:
    if not token or not token.startswith("ct."):
        return None
    parts = token.split(".", 2)
    if len(parts) != 3:
        return None
    _, encoded, sig = parts
    expected_sig = hmac.new(_session_secret(), encoded.encode("utf-8"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected_sig):
        return None
    try:
        padded = encoded + "=" * (-len(encoded) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("utf-8")).decode("utf-8"))
        if payload.get("scope") != "caretaker_vault" or payload.get("hid") != household_id:
            return None
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def compute_sha256_chain(
    prev_hash: str,
    encrypted_payload: str,
    timestamp_iso: str,
    actor_id: str,
    event_type: str,
) -> str:
    material = f"{prev_hash}|{event_type}|{actor_id}|{timestamp_iso}|{encrypted_payload}"
    return hashlib.sha256(material.encode("utf-8")).hexdigest()


def verify_sha256_chain(entries: list[Any]) -> bool:
    expected_prev = "GENESIS"
    for entry in sorted(entries, key=lambda e: e.seq):
        if entry.prev_hash != expected_prev:
            return False
        recomputed = compute_sha256_chain(
            prev_hash=entry.prev_hash,
            encrypted_payload=entry.encrypted_payload,
            timestamp_iso=entry.created_at,
            actor_id=entry.actor_id,
            event_type=entry.event_type,
        )
        if entry.entry_hash != recomputed:
            return False
        expected_prev = entry.entry_hash
    return True
