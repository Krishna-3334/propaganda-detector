"""Fixed-window rate limiting.

Uses Redis when `PI_REDIS_URL` is set and reachable, so limits hold across
several API workers. Otherwise it falls back to an in-process counter, which is
correct for a single worker (local development and tests).
"""
from __future__ import annotations

import logging
import threading
import time

from fastapi import HTTPException, Request, status

from .config import get_settings

log = logging.getLogger("pi.ratelimit")


class RateLimiter:
    def __init__(self, redis_url: str | None):
        self._redis = None
        self._lock = threading.Lock()
        self._mem: dict[str, tuple[int, float]] = {}
        if redis_url:
            try:
                import redis

                client = redis.Redis.from_url(redis_url, socket_connect_timeout=1, socket_timeout=1)
                client.ping()
                self._redis = client
                log.info("rate limiter: using Redis")
            except Exception as exc:  # Redis is optional; never block the API on it
                log.warning("rate limiter: Redis unavailable (%s); using in-memory counters", exc)

    @property
    def backend(self) -> str:
        return "redis" if self._redis is not None else "memory"

    def hit(self, key: str, limit: int, window: int = 60) -> tuple[bool, int]:
        """Count one request. Returns (allowed, seconds until the window resets)."""
        if self._redis is not None:
            try:
                k = f"pi:rl:{key}"
                n = self._redis.incr(k)
                if n == 1:
                    self._redis.expire(k, window)
                ttl = max(1, int(self._redis.ttl(k)))
                return n <= limit, ttl
            except Exception as exc:
                log.warning("rate limiter: Redis error (%s); allowing request", exc)
                return True, 0
        now = time.monotonic()
        with self._lock:
            n, reset = self._mem.get(key, (0, now + window))
            if now >= reset:
                n, reset = 0, now + window
            n += 1
            self._mem[key] = (n, reset)
            if len(self._mem) > 10_000:  # drop expired keys so the map cannot grow without bound
                self._mem = {k: v for k, v in self._mem.items() if v[1] > now}
            return n <= limit, max(1, int(reset - now))

    def reset(self) -> None:
        with self._lock:
            self._mem.clear()


_limiter: RateLimiter | None = None


def get_limiter() -> RateLimiter:
    global _limiter
    if _limiter is None:
        _limiter = RateLimiter(get_settings().redis_url)
    return _limiter


def rate_limit(scope: str):
    """FastAPI dependency: limit requests per client IP for one scope ("auth" or "analysis")."""

    def dependency(request: Request) -> None:
        s = get_settings()
        limit = s.rate_limit_auth_per_minute if scope == "auth" else s.rate_limit_analysis_per_minute
        client = request.client.host if request.client else "unknown"
        allowed, retry = get_limiter().hit(f"{scope}:{client}", limit)
        if not allowed:
            raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, detail="Too many requests. Try again shortly.",
                                headers={"Retry-After": str(retry)})

    return dependency
