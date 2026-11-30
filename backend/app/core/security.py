"""Password hashing (Argon2id) and signed access tokens (JWT, HS256)."""
from __future__ import annotations

import datetime as dt

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from .config import get_settings

_hasher = PasswordHasher()
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    try:
        return _hasher.verify(hashed, password)
    except (VerificationError, InvalidHashError):
        return False


def create_access_token(user_id: int) -> tuple[str, int]:
    s = get_settings()
    now = dt.datetime.now(dt.timezone.utc)
    ttl = s.access_token_minutes * 60
    token = jwt.encode({"sub": str(user_id), "iat": now, "exp": now + dt.timedelta(seconds=ttl)}, s.resolved_secret(), algorithm=ALGORITHM)
    return token, ttl


def decode_access_token(token: str) -> int | None:
    try:
        payload = jwt.decode(token, get_settings().resolved_secret(), algorithms=[ALGORITHM])
        return int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None
