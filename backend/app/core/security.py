import hashlib
import json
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
