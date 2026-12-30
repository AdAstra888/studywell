"""Admin management endpoints (/api/v1/admin/...) protected by server-side RBAC."""

from __future__ import annotations

import json
import sqlite3
import uuid
from typing import Any

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, StrictBool, StrictInt

from app.auth import AuthenticatedUser, require_admin_actor
from app.db import (
    VALID_EXERCISE_CATEGORIES,
    VALID_SOURCES,
    get_connection,
    serialize_user,
    utc_now_iso,
)
from app.errors import ApiError
from app.routes_business import serialize_exercise, serialize_feedback

admin_router = APIRouter(prefix="/api/v1/admin", tags=["admin"])


# ---------------------------------------------------------------------------
# Users Management
# ---------------------------------------------------------------------------


class UpdateUserStatusRequest(BaseModel):
    isActive: StrictBool


@admin_router.get("/users")
def admin_list_users(
    request: Request,
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> list[dict[str, Any]]:
    conn = get_connection(request.app.state.db_path)
    try:
        rows = conn.execute(
            """
            SELECT * FROM "user"
            WHERE username IS NOT NULL
            ORDER BY created_at DESC, rowid DESC
            """
        ).fetchall()
        return [serialize_user(r) for r in rows]
    finally:
        conn.close()


@admin_router.patch("/users/{user_id}/status")
def admin_update_user_status(
    user_id: str,
    body: UpdateUserStatusRequest,
    request: Request,
    admin: AuthenticatedUser = Depends(require_admin_actor),
) -> dict[str, Any]:
    if user_id == admin.id and body.isActive is False:
        raise ApiError(400, "CANNOT_DISABLE_SELF", "不能禁用当前正在使用的管理员账号")

    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            'SELECT * FROM "user" WHERE id = ? AND username IS NOT NULL',
            (user_id,),
        ).fetchone()
        if existing is None:
            raise ApiError(404, "NOT_FOUND", "注册用户不存在")

        now = utc_now_iso()
        conn.execute(
            'UPDATE "user" SET is_active = ?, updated_at = ? WHERE id = ?',
            (1 if body.isActive else 0, now, user_id),
        )
        conn.commit()
        row = conn.execute('SELECT * FROM "user" WHERE id = ?', (user_id,)).fetchone()
        assert row is not None
        return serialize_user(row)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Exercises Management (Full CRUD)
# ---------------------------------------------------------------------------


class CreateExerciseRequest(BaseModel):
    id: str | None = None
    title: str
    category: str
    durationSeconds: StrictInt
    demoDurationSeconds: StrictInt = 5
    sceneTip: str
    steps: list[str]
    benefit: str
    isBuiltIn: StrictBool = False


class PatchExerciseRequest(BaseModel):
    title: str | None = None
    category: str | None = None
    durationSeconds: StrictInt | None = None
    demoDurationSeconds: StrictInt | None = None
    sceneTip: str | None = None
    steps: list[str] | None = None
    benefit: str | None = None
    isBuiltIn: StrictBool | None = None


def _validate_steps(steps: list[str]) -> list[str]:
    cleaned = [s.strip() for s in steps if isinstance(s, str) and s.strip()]
    if not cleaned:
        raise ApiError(400, "INVALID_ARGUMENT", "steps 至少需要包含一条非空步骤")
    return cleaned


@admin_router.get("/exercises")
def admin_list_exercises(
    request: Request,
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> list[dict[str, Any]]:
    conn = get_connection(request.app.state.db_path)
    try:
        rows = conn.execute(
            "SELECT * FROM exercise_item ORDER BY is_built_in DESC, rowid ASC"
        ).fetchall()
        return [serialize_exercise(r) for r in rows]
    finally:
        conn.close()


@admin_router.post("/exercises", status_code=201)
def admin_create_exercise(
    body: CreateExerciseRequest,
    request: Request,
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> dict[str, Any]:
    title = (body.title or "").strip()
    if not title or len(title) > 80:
        raise ApiError(400, "INVALID_ARGUMENT", "title 长度须在 1~80 之间")
    if body.category not in VALID_EXERCISE_CATEGORIES:
        raise ApiError(400, "INVALID_ARGUMENT", "category 分类非法")
    if body.durationSeconds <= 0:
        raise ApiError(400, "INVALID_ARGUMENT", "durationSeconds 必须大于 0")
    if body.demoDurationSeconds <= 0:
        raise ApiError(400, "INVALID_ARGUMENT", "demoDurationSeconds 必须大于 0")
    scene_tip = (body.sceneTip or "").strip()
    if not scene_tip or len(scene_tip) > 255:
        raise ApiError(400, "INVALID_ARGUMENT", "sceneTip 长度须在 1~255 之间")
    benefit = (body.benefit or "").strip()
    if not benefit or len(benefit) > 255:
        raise ApiError(400, "INVALID_ARGUMENT", "benefit 长度须在 1~255 之间")
    steps = _validate_steps(body.steps)

    exercise_id = (body.id or "").strip() or f"ex_{uuid.uuid4().hex[:12]}"
    if len(exercise_id) > 64:
        raise ApiError(400, "INVALID_ARGUMENT", "id 长度不能超过 64")

    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT id FROM exercise_item WHERE id = ?", (exercise_id,)
        ).fetchone()
        if existing is not None:
            raise ApiError(409, "EXERCISE_EXISTS", "该动作 ID 已存在")

        conn.execute(
            """
            INSERT INTO exercise_item (
                id, title, category, duration_seconds, demo_duration_seconds,
                scene_tip, steps_json, benefit, is_built_in
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                exercise_id,
                title,
                body.category,
                body.durationSeconds,
                body.demoDurationSeconds,
                scene_tip,
                json.dumps(steps, ensure_ascii=False),
                benefit,
                1 if body.isBuiltIn else 0,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM exercise_item WHERE id = ?", (exercise_id,)
        ).fetchone()
        assert row is not None
        return serialize_exercise(row)
    finally:
        conn.close()


@admin_router.patch("/exercises/{exercise_id}")
def admin_update_exercise(
    exercise_id: str,
    body: PatchExerciseRequest,
    request: Request,
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> dict[str, Any]:
    fields_set = body.model_fields_set
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM exercise_item WHERE id = ?", (exercise_id,)
        ).fetchone()
        if existing is None:
            raise ApiError(404, "NOT_FOUND", "微运动动作不存在")

        title = existing["title"]
        if "title" in fields_set:
            cleaned = (body.title or "").strip()
            if not cleaned or len(cleaned) > 80:
                raise ApiError(400, "INVALID_ARGUMENT", "title 长度须在 1~80 之间")
            title = cleaned

        category = existing["category"]
        if "category" in fields_set:
            if body.category not in VALID_EXERCISE_CATEGORIES:
                raise ApiError(400, "INVALID_ARGUMENT", "category 分类非法")
            category = body.category

        duration_seconds = int(existing["duration_seconds"])
        if "durationSeconds" in fields_set:
            if body.durationSeconds is None or body.durationSeconds <= 0:
                raise ApiError(400, "INVALID_ARGUMENT", "durationSeconds 必须大于 0")
            duration_seconds = body.durationSeconds

        demo_duration_seconds = int(existing["demo_duration_seconds"])
        if "demoDurationSeconds" in fields_set:
            if body.demoDurationSeconds is None or body.demoDurationSeconds <= 0:
                raise ApiError(400, "INVALID_ARGUMENT", "demoDurationSeconds 必须大于 0")
            demo_duration_seconds = body.demoDurationSeconds

        scene_tip = existing["scene_tip"]
        if "sceneTip" in fields_set:
            cleaned = (body.sceneTip or "").strip()
            if not cleaned or len(cleaned) > 255:
                raise ApiError(400, "INVALID_ARGUMENT", "sceneTip 长度须在 1~255 之间")
            scene_tip = cleaned

        steps_json = existing["steps_json"]
        if "steps" in fields_set:
            if body.steps is None:
                raise ApiError(400, "INVALID_ARGUMENT", "steps 不能为空")
            steps_json = json.dumps(_validate_steps(body.steps), ensure_ascii=False)

        benefit = existing["benefit"]
        if "benefit" in fields_set:
            cleaned = (body.benefit or "").strip()
            if not cleaned or len(cleaned) > 255:
                raise ApiError(400, "INVALID_ARGUMENT", "benefit 长度须在 1~255 之间")
            benefit = cleaned

        is_built_in = int(existing["is_built_in"])
        if "isBuiltIn" in fields_set and body.isBuiltIn is not None:
            is_built_in = 1 if body.isBuiltIn else 0

        conn.execute(
            """
            UPDATE exercise_item
            SET title = ?, category = ?, duration_seconds = ?,
                demo_duration_seconds = ?, scene_tip = ?, steps_json = ?,
                benefit = ?, is_built_in = ?
            WHERE id = ?
            """,
            (
                title,
                category,
                duration_seconds,
                demo_duration_seconds,
                scene_tip,
                steps_json,
                benefit,
                is_built_in,
                exercise_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM exercise_item WHERE id = ?", (exercise_id,)
        ).fetchone()
        assert row is not None
        return serialize_exercise(row)
    finally:
        conn.close()


@admin_router.delete("/exercises/{exercise_id}", status_code=204)
def admin_delete_exercise(
    exercise_id: str,
    request: Request,
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> Response:
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT id FROM exercise_item WHERE id = ?", (exercise_id,)
        ).fetchone()
        if existing is None:
            raise ApiError(404, "NOT_FOUND", "微运动动作不存在")

        try:
            conn.execute("DELETE FROM exercise_item WHERE id = ?", (exercise_id,))
            conn.commit()
        except sqlite3.IntegrityError as exc:
            conn.rollback()
            raise ApiError(
                409,
                "EXERCISE_IN_USE",
                "该微运动动作已被历史活动记录引用，无法直接删除",
            ) from exc
        return Response(status_code=204)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Feedbacks Management
# ---------------------------------------------------------------------------


@admin_router.get("/feedbacks")
def admin_list_feedbacks(
    request: Request,
    source: str | None = Query(default=None),
    userId: str | None = Query(default=None),
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> list[dict[str, Any]]:
    if source is not None and source not in VALID_SOURCES:
        raise ApiError(400, "INVALID_ARGUMENT", "source 必须为 demo 或 normal")

    conditions: list[str] = []
    params: list[Any] = []
    if source is not None:
        conditions.append("source = ?")
        params.append(source)
    if userId is not None:
        conditions.append("user_id = ?")
        params.append(userId)

    where_clause = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    conn = get_connection(request.app.state.db_path)
    try:
        rows = conn.execute(
            f"SELECT * FROM user_feedback {where_clause} ORDER BY created_at DESC, rowid DESC",
            params,
        ).fetchall()
        return [serialize_feedback(r) for r in rows]
    finally:
        conn.close()


@admin_router.delete("/feedbacks/{feedback_id}", status_code=204)
def admin_delete_feedback(
    feedback_id: str,
    request: Request,
    _admin: AuthenticatedUser = Depends(require_admin_actor),
) -> Response:
    conn = get_connection(request.app.state.db_path)
    try:
        conn.execute("DELETE FROM user_feedback WHERE id = ?", (feedback_id,))
        conn.commit()
        return Response(status_code=204)
    finally:
        conn.close()
