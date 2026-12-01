import hashlib
import secrets
import time
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from db import database, queries
from responses.http import ApiError

_bearer = HTTPBearer(auto_error=False)


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def generate_token(label: str = "", user_id: int | None = None, ttl_days: int | None = None) -> str:
    """Creates and stores a new API token. The plain token is only returned here, never stored.
    ttl_days=None means the token does not expire (local tokens)."""
    token = secrets.token_urlsafe(32)
    expires_at = time.time() + ttl_days * 86400 if ttl_days else None
    with database.session() as conn:
        queries.insert_token(conn, _hash(token), user_id, label, expires_at)
    return token


def verify_token(token: str) -> dict | None:
    """Returns the stored token record if the token is valid and unexpired."""
    with database.session() as conn:
        record = queries.get_token(conn, _hash(token))
    if record is None or (record["expires_at"] is not None and record["expires_at"] < time.time()):
        return None
    return record


def require_token(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict:
    """FastAPI dependency: 401 with the contract Error response unless a valid Bearer token is sent."""
    if creds is None:
        raise ApiError(401, "Missing token. Send 'Authorization: Bearer <token>'", "auth/tokens.py")
    record = verify_token(creds.credentials)
    if record is None:
        raise ApiError(401, "Invalid or expired token", "auth/tokens.py")
    return record
