"""User endpoints (WIP): registration and lookup. Email code verification is not implemented yet."""
import sqlite3
import time
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
import config
from auth.tokens import generate_token, require_token
from db import database, queries
from responses.OK import OK
from responses.http import ApiError, respond

router = APIRouter(tags=["user"])


class NewUser(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    name: str = Field(min_length=1, max_length=100)
    token_ttl_days: int = Field(default=config.DEFAULT_TOKEN_TTL_DAYS, ge=1, le=365)


@router.post("/user")
def register(user: NewUser):
    start = time.perf_counter()
    try:
        with database.session() as conn:
            user_id = queries.create_user(conn, user.email, user.name, user.token_ttl_days)
    except sqlite3.IntegrityError:
        raise ApiError(400, "A user with this email already exists", "auth/routes.py")
    token = generate_token(label=user.email, user_id=user_id, ttl_days=user.token_ttl_days)
    return respond(OK(Message="User created", Data=[{"id": user_id, "email": user.email, "name": user.name,
                                                       "token": token}],
                      Duration=f"{time.perf_counter() - start:.2f}s", Resource="Database"))


@router.get("/user")
def me(token: dict = Depends(require_token)):
    start = time.perf_counter()
    with database.session() as conn:
        user = queries.get_user(conn, token["user_id"]) if token["user_id"] else None
    if user is None:
        raise ApiError(404, "This token is not linked to a user", "auth/routes.py")
    return respond(OK(Message="Operation Successful", Data=[user],
                      Duration=f"{time.perf_counter() - start:.2f}s", Resource="Database"))
