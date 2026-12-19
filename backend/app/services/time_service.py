"""Authoritative India / Mumbai (Asia/Kolkata) clock helper.

Cross-checks Google's public HTTP Date header (with a short cache & strict timeout)
and converts cleanly to IST (`Asia/Kolkata`), falling back to local system UTC/IST
when offline or inside sandboxed test environments.
"""

from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import time
from zoneinfo import ZoneInfo

import httpx

IST_ZONE = ZoneInfo("Asia/Kolkata")
_CACHE_TTL_SECONDS = 60.0
_cached_offset_seconds: float = 0.0
_cached_source: str = "server-ist"
_last_probe_monotonic: float = 0.0


def _probe_google_offset() -> tuple[float, str]:
    global _cached_offset_seconds, _cached_source, _last_probe_monotonic
    now_mono = time.monotonic()
    if _last_probe_monotonic > 0 and (now_mono - _last_probe_monotonic) < _CACHE_TTL_SECONDS:
        return _cached_offset_seconds, _cached_source

    try:
        with httpx.Client(timeout=1.5) as client:
            resp = client.head("https://www.google.com/generate_204")
            date_header = resp.headers.get("Date")
            if date_header:
                google_utc = parsedate_to_datetime(date_header)
                if google_utc.tzinfo is None:
                    google_utc = google_utc.replace(tzinfo=timezone.utc)
                local_utc = datetime.now(timezone.utc)
                _cached_offset_seconds = (google_utc - local_utc).total_seconds()
                _cached_source = "google-ist"
                _last_probe_monotonic = now_mono
                return _cached_offset_seconds, _cached_source
    except Exception:
        pass

    _cached_offset_seconds = 0.0
    _cached_source = "server-ist"
    _last_probe_monotonic = now_mono
    return 0.0, "server-ist"


def get_india_now(sync_google: bool = False, zone_name: str = "Asia/Kolkata") -> tuple[datetime, str]:
    offset_seconds = 0.0
    source = "server-ist"
    if sync_google:
        offset_seconds, source = _probe_google_offset()
    target_zone = ZoneInfo(zone_name or "Asia/Kolkata")
    now_utc = datetime.now(timezone.utc) + timedelta(seconds=offset_seconds)
    return now_utc.astimezone(target_zone), source


def today_iso_ist() -> str:
    dt, _ = get_india_now(sync_google=False)
    return dt.date().isoformat()


def get_mumbai_time_info(sync_google: bool = True) -> dict[str, object]:
    dt, source = get_india_now(sync_google=sync_google, zone_name="Asia/Kolkata")
    return {
        "iso_timestamp": dt.isoformat(timespec="seconds"),
        "local_date": dt.date().isoformat(),
        "formatted_date": dt.strftime("%a, %d %b %Y"),
        "formatted_time": dt.strftime("%I:%M:%S %p"),
        "day_of_week": dt.strftime("%A"),
        "time_zone": "Asia/Kolkata",
        "source": source,
        "epoch_ms": int(dt.timestamp() * 1000),
    }
