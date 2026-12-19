from __future__ import annotations

from collections import deque
from threading import Lock
import time
from fastapi import HTTPException, Request

class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._buckets: dict[str, deque[float]] = {}
        self._lock = Lock()

    def check(self, key: str) -> None:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._buckets.setdefault(key, deque())
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                raise HTTPException(
                    status_code=429,
                    detail="Rate limit reached. Please wait a few seconds before sending again.",
                )
            bucket.append(now)

chat_rate_limiter = SlidingWindowRateLimiter(max_requests=45, window_seconds=60)
emergency_rate_limiter = SlidingWindowRateLimiter(max_requests=90, window_seconds=60)

def _client_key(request: Request, scope: str) -> str:
    forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
    host = forwarded or (request.client.host if request.client else "local")
    return f"{scope}:{host}"

def limit_chat_requests(request: Request) -> None:
    chat_rate_limiter.check(_client_key(request, "chat"))

def limit_emergency_requests(request: Request) -> None:
    emergency_rate_limiter.check(_client_key(request, "emergency"))
