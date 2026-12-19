"""JWT authentication, cookie/bearer extraction, and strict role/user isolation."""

from __future__ import annotations

import os
import secrets
import sqlite3
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import jwt
from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel

from app.db import (
    DEMO_USER_ID,
    NORMAL_USER_ID,
    ensure_guest_user,
    ensure_user_setting,
    get_connection,
    hash_password,
    serialize_user,
    utc_now_iso,
    verify_password,
)
from app.errors import ApiError

COOKIE_NAME = "studywell_token"
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 24


@dataclass(frozen=True)
class AuthenticatedUser:
    id: str
    username: str
    display_name: str
    role: str
    is_active: bool
    created_at: str
    updated_at: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "username": self.username,
            "displayName": self.display_name,
            "role": self.role,
            "isActive": self.is_active,
            "createdAt": self.created_at,
            "updatedAt": self.updated_at,
        }


def resolve_jwt_secret(db_path: str | Path) -> str:
    """Resolve JWT signing secret from env var or ephemeral runtime secret file."""
    env_secret = os.environ.get("STUDYWELL_JWT_SECRET", "").strip()
    if env_secret:
        return env_secret

    db_str = str(db_path)
    if db_str == ":memory:":
        return secrets.token_urlsafe(32)

    secret_file = Path(db_str).parent / ".studywell_jwt_secret"
    secret_file.parent.mkdir(parents=True, exist_ok=True)
    if secret_file.exists():
        stored = secret_file.read_text(encoding="utf-8").strip()
        if stored:
            return stored
    generated = secrets.token_urlsafe(32)
    secret_file.write_text(generated, encoding="utf-8")
    return generated


def is_guest_user_id(user_id: str) -> bool:
    """Return True iff user_id belongs to the isolated guest namespace."""
    return user_id in (DEMO_USER_ID, NORMAL_USER_ID) or user_id.startswith("guest-")


def create_access_token(user: dict[str, Any], secret: str) -> str:
    """Create a 24h HS256 JWT token."""
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user["id"],
        "username": user["username"],
        "role": user["role"],
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(hours=JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, secret, algorithm=JWT_ALGORITHM)


def extract_raw_token(request: Request) -> str | None:
    """Extract JWT token from Authorization Bearer header or HttpOnly cookie."""
    auth_header = request.headers.get("authorization")
    if auth_header:
        parts = auth_header.strip().split(" ", 1)
        if len(parts) == 2 and parts[0].lower() == "bearer" and parts[1].strip():
            return parts[1].strip()
        # Non-empty malformed Authorization header
        return auth_header.strip()

    cookie_token = request.cookies.get(COOKIE_NAME)
    if cookie_token and cookie_token.strip():
        return cookie_token.strip()
    return None


def _load_user_from_token(
    request: Request, token: str
) -> tuple[AuthenticatedUser | None, str | None]:
    """Decode JWT and load current user row from DB.

    Returns (user, error_reason) where error_reason is None, 'invalid', or 'disabled'.
    """
    secret: str = request.app.state.jwt_secret
    try:
        payload = jwt.decode(token, secret, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return None, "invalid"

    user_id = payload.get("sub")
    if not isinstance(user_id, str) or not user_id:
        return None, "invalid"

    conn = get_connection(request.app.state.db_path)
    try:
        row = conn.execute(
            'SELECT * FROM "user" WHERE id = ? AND username IS NOT NULL',
            (user_id,),
        ).fetchone()
    finally:
        conn.close()

    if row is None:
        return None, "invalid"

    if not bool(row["is_active"]):
        return None, "disabled"

    return (
        AuthenticatedUser(
            id=row["id"],
            username=row["username"],
            display_name=row["display_name"],
            role=row["role"],
            is_active=True,
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        ),
        None,
    )


def get_optional_actor(request: Request) -> AuthenticatedUser | None:
    """Resolve authenticated actor if token is present; reject invalid or disabled tokens."""
    token = extract_raw_token(request)
    if token is None:
        return None
    user, err = _load_user_from_token(request, token)
    if err == "disabled":
        raise ApiError(403, "ACCOUNT_DISABLED", "该账号已被禁用，无法继续访问")
    if err is not None or user is None:
        raise ApiError(401, "UNAUTHORIZED", "登录凭证无效或已过期，请重新登录")
    return user


def require_admin_actor(request: Request) -> AuthenticatedUser:
    """Require an authenticated, active admin user."""
    token = extract_raw_token(request)
    if token is None:
        raise ApiError(401, "UNAUTHORIZED", "需要管理员登录")
    user, err = _load_user_from_token(request, token)
    if err == "disabled":
        raise ApiError(403, "ACCOUNT_DISABLED", "该管理员账号已被禁用")
    if err is not None or user is None:
        raise ApiError(401, "UNAUTHORIZED", "登录凭证无效或已过期")
    if user.role != "admin":
        raise ApiError(403, "FORBIDDEN", "需要管理员权限")
    return user


def authorize_user_scope(
    actor: AuthenticatedUser | None,
    target_user_id: str,
    conn: sqlite3.Connection | None = None,
) -> None:
    """Enforce strict guest vs registered-user isolation.

    - Guest (actor is None): allowed ONLY on guest user IDs (demo-user, normal-user, guest-*).
      Attempting to access any non-guest userId raises 401.
    - Authenticated user: allowed ONLY on their own userId (actor.id == target_user_id).
      Attempting to access any other userId (registered or guest) raises 403.
    """
    if not target_user_id or not target_user_id.strip():
        raise ApiError(400, "INVALID_ARGUMENT", "userId 不能为空")

    if actor is None:
        if not is_guest_user_id(target_user_id):
            raise ApiError(401, "UNAUTHORIZED", "访问注册用户数据需要先登录")
        if conn is not None:
            ensure_guest_user(conn, target_user_id)
        return

    if actor.id != target_user_id:
        raise ApiError(403, "FORBIDDEN", "无权访问其他用户的数据")


def _set_auth_cookie(response: Response, token: str) -> None:
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        httponly=True,
        samesite="lax",
        path="/",
        max_age=JWT_EXPIRE_HOURS * 3600,
    )


class RegisterRequest(BaseModel):
    username: str
    password: str
    displayName: str | None = None


class LoginRequest(BaseModel):
    username: str
    password: str


auth_router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@auth_router.post("/register", status_code=201)
def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    raw_username = body.username
    if not isinstance(raw_username, str) or raw_username != raw_username.strip():
        raise ApiError(400, "INVALID_ARGUMENT", "用户名首尾不能包含空白字符")
    username = raw_username.strip()
    if len(username) < 2 or len(username) > 32:
        raise ApiError(400, "INVALID_ARGUMENT", "用户名长度须在 2~32 个字符之间")
    if any(ch.isspace() for ch in username):
        raise ApiError(400, "INVALID_ARGUMENT", "用户名不能包含空白字符")

    password = body.password
    if not isinstance(password, str) or len(password) < 6:
        raise ApiError(400, "INVALID_ARGUMENT", "密码长度不能少于 6 位")
    if len(password.encode("utf-8")) > 72:
        raise ApiError(400, "INVALID_ARGUMENT", "密码长度不能超过 72 字节")

    display_name = (body.displayName or "").strip() or username
    if len(display_name) > 64:
        raise ApiError(400, "INVALID_ARGUMENT", "昵称长度不能超过 64 个字符")

    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            'SELECT id FROM "user" WHERE username = ?', (username,)
        ).fetchone()
        if existing is not None:
            raise ApiError(409, "USERNAME_TAKEN", "该用户名已被注册")

        now = utc_now_iso()
        user_id = f"usr_{uuid.uuid4().hex[:16]}"
        pw_hash = hash_password(password)
        try:
            conn.execute(
                """
                INSERT INTO "user" (
                    id, display_name, created_at, updated_at,
                    username, password_hash, role, is_active
                ) VALUES (?, ?, ?, ?, ?, ?, 'student', 1)
                """,
                (user_id, display_name, now, now, username, pw_hash),
            )
            ensure_user_setting(conn, user_id)
            conn.commit()
        except sqlite3.IntegrityError as exc:
            conn.rollback()
            raise ApiError(409, "USERNAME_TAKEN", "该用户名已被注册") from exc

        row = conn.execute('SELECT * FROM "user" WHERE id = ?', (user_id,)).fetchone()
        assert row is not None
        user_dict = serialize_user(row)
    finally:
        conn.close()

    token = create_access_token(user_dict, request.app.state.jwt_secret)
    _set_auth_cookie(response, token)
    return {"user": user_dict, "token": token}


@auth_router.post("/login")
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
) -> dict[str, Any]:
    username = (body.username or "").strip()
    password = body.password or ""
    if not username or not password:
        raise ApiError(401, "INVALID_CREDENTIALS", "用户名或密码错误")

    conn = get_connection(request.app.state.db_path)
    try:
        row = conn.execute(
            'SELECT * FROM "user" WHERE username = ?', (username,)
        ).fetchone()
    finally:
        conn.close()

    if row is None or not verify_password(password, row["password_hash"] or ""):
        raise ApiError(401, "INVALID_CREDENTIALS", "用户名或密码错误")

    if not bool(row["is_active"]):
        raise ApiError(403, "ACCOUNT_DISABLED", "该账号已被禁用，请联系管理员")

    user_dict = serialize_user(row)
    token = create_access_token(user_dict, request.app.state.jwt_secret)
    _set_auth_cookie(response, token)
    return {"user": user_dict, "token": token}


@auth_router.post("/logout")
def logout(response: Response) -> dict[str, Any]:
    response.delete_cookie(key=COOKIE_NAME, path="/", samesite="lax")
    return {"ok": True}


@auth_router.get("/me")
def get_me(request: Request) -> dict[str, Any]:
    token = extract_raw_token(request)
    if token is None:
        return {"authenticated": False, "user": None}
    user, err = _load_user_from_token(request, token)
    if err == "disabled":
        raise ApiError(403, "ACCOUNT_DISABLED", "该账号已被禁用")
    if err is not None or user is None:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": user.to_dict()}
