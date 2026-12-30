"""Core StudyWell v1/v2 business API endpoints strictly aligned with docs/spec/data-and-api.md."""

from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import date, datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, Query, Request, Response
from pydantic import BaseModel, StrictBool, StrictInt

from app.auth import (
    AuthenticatedUser,
    authorize_user_scope,
    get_optional_actor,
    is_guest_user_id,
)
from app.db import (
    SHANGHAI_TZ,
    VALID_REMINDER_ACTIONS,
    VALID_SESSION_STATUSES,
    VALID_SOURCES,
    ensure_guest_user,
    ensure_user_setting,
    get_connection,
    get_user_demo_state,
    normalize_iso_timestamp,
    parse_iso_datetime,
    reseed_demo_data_for_user,
    set_user_demo_state,
    to_shanghai_date_str,
    utc_now_iso,
)
from app.errors import ApiError

business_router = APIRouter(prefix="/api/v1", tags=["business"])

ALLOWED_SESSION_TRANSITIONS: dict[str, set[str]] = {
    "idle": {"idle", "running"},
    "running": {"running", "paused", "completed", "ended"},
    "paused": {"paused", "running", "ended"},
    "completed": set(),
    "ended": set(),
}


def _validate_source(source: str) -> str:
    if source not in VALID_SOURCES:
        raise ApiError(400, "INVALID_ARGUMENT", "source 必须为 demo 或 normal")
    return source


def _parse_date_param(value: str | None, param_name: str) -> date | None:
    if value is None or value == "":
        return None
    try:
        return date.fromisoformat(value)
    except ValueError as exc:
        raise ApiError(
            400, "INVALID_ARGUMENT", f"{param_name} 必须为 YYYY-MM-DD 格式"
        ) from exc


def _parse_and_normalize_ts(value: str, field_name: str) -> str:
    try:
        return normalize_iso_timestamp(value)
    except ValueError as exc:
        raise ApiError(
            400, "INVALID_ARGUMENT", f"{field_name} 必须为有效的 ISO 8601 时间字符串"
        ) from exc


def _date_in_range(day_str: str, from_date: date | None, to_date: date | None) -> bool:
    d = date.fromisoformat(day_str)
    if from_date is not None and d < from_date:
        return False
    if to_date is not None and d > to_date:
        return False
    return True


def _serialize_setting(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "userId": row["user_id"],
        "normalFocusMinutes": int(row["normal_focus_minutes"]),
        "normalSnoozeMinutes": int(row["normal_snooze_minutes"]),
        "demoFocusSeconds": int(row["demo_focus_seconds"]),
        "demoSnoozeSeconds": int(row["demo_snooze_seconds"]),
        "reminderEnabled": bool(row["reminder_enabled"]),
        "soundEnabled": bool(row["sound_enabled"]),
        "updatedAt": row["updated_at"],
    }


def serialize_exercise(row: sqlite3.Row) -> dict[str, Any]:
    steps_raw = row["steps_json"]
    try:
        steps = json.loads(steps_raw)
        if not isinstance(steps, list):
            steps = []
    except (TypeError, ValueError):
        steps = []
    return {
        "id": row["id"],
        "title": row["title"],
        "category": row["category"],
        "durationSeconds": int(row["duration_seconds"]),
        "demoDurationSeconds": int(row["demo_duration_seconds"]),
        "sceneTip": row["scene_tip"],
        "steps": steps,
        "benefit": row["benefit"],
        "isBuiltIn": bool(row["is_built_in"]),
    }


def _serialize_session(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "source": row["source"],
        "status": row["status"],
        "plannedFocusSeconds": int(row["planned_focus_seconds"]),
        "elapsedFocusSeconds": int(row["elapsed_focus_seconds"]),
        "startedAt": row["started_at"],
        "endedAt": row["ended_at"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def _serialize_reminder(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "sessionId": row["session_id"],
        "source": row["source"],
        "roundNo": int(row["round_no"]),
        "attemptNo": int(row["attempt_no"]),
        "action": row["action"],
        "triggeredAt": row["triggered_at"],
        "respondedAt": row["responded_at"],
        "createdAt": row["created_at"],
    }


def _serialize_activity(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "source": row["source"],
        "sessionId": row["session_id"],
        "reminderId": row["reminder_id"],
        "exerciseId": row["exercise_id"],
        "exerciseTitle": row["exercise_title"],
        "startedAt": row["started_at"],
        "completedAt": row["completed_at"],
        "durationSeconds": int(row["duration_seconds"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def serialize_feedback(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "userId": row["user_id"],
        "source": row["source"],
        "rating": int(row["rating"]) if row["rating"] is not None else None,
        "content": row["content"],
        "createdAt": row["created_at"],
    }


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------


@business_router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "version": "2.0.0"}


# ---------------------------------------------------------------------------
# User Setting
# ---------------------------------------------------------------------------


class UpdateSettingRequest(BaseModel):
    normalFocusMinutes: StrictInt
    normalSnoozeMinutes: StrictInt
    demoFocusSeconds: StrictInt
    demoSnoozeSeconds: StrictInt
    reminderEnabled: StrictBool
    soundEnabled: StrictBool


@business_router.get("/users/{user_id}/setting")
def get_user_setting(
    user_id: str,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, user_id, conn=conn)
        row = ensure_user_setting(conn, user_id)
        conn.commit()
        return _serialize_setting(row)
    finally:
        conn.close()


@business_router.put("/users/{user_id}/setting")
def update_user_setting(
    user_id: str,
    body: UpdateSettingRequest,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    if not (1 <= body.normalFocusMinutes <= 180):
        raise ApiError(400, "INVALID_ARGUMENT", "normalFocusMinutes 必须在 1~180 之间")
    if not (1 <= body.normalSnoozeMinutes <= 60):
        raise ApiError(400, "INVALID_ARGUMENT", "normalSnoozeMinutes 必须在 1~60 之间")
    if not (1 <= body.demoFocusSeconds <= 600):
        raise ApiError(400, "INVALID_ARGUMENT", "demoFocusSeconds 必须在 1~600 之间")
    if not (1 <= body.demoSnoozeSeconds <= 300):
        raise ApiError(400, "INVALID_ARGUMENT", "demoSnoozeSeconds 必须在 1~300 之间")

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, user_id, conn=conn)
        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO user_setting (
                user_id, normal_focus_minutes, normal_snooze_minutes,
                demo_focus_seconds, demo_snooze_seconds,
                reminder_enabled, sound_enabled, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                normal_focus_minutes = excluded.normal_focus_minutes,
                normal_snooze_minutes = excluded.normal_snooze_minutes,
                demo_focus_seconds = excluded.demo_focus_seconds,
                demo_snooze_seconds = excluded.demo_snooze_seconds,
                reminder_enabled = excluded.reminder_enabled,
                sound_enabled = excluded.sound_enabled,
                updated_at = excluded.updated_at
            """,
            (
                user_id,
                body.normalFocusMinutes,
                body.normalSnoozeMinutes,
                body.demoFocusSeconds,
                body.demoSnoozeSeconds,
                1 if body.reminderEnabled else 0,
                1 if body.soundEnabled else 0,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM user_setting WHERE user_id = ?", (user_id,)
        ).fetchone()
        assert row is not None
        return _serialize_setting(row)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Exercises (Public Read)
# ---------------------------------------------------------------------------


@business_router.get("/exercises")
def list_exercises(
    request: Request,
    _actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> list[dict[str, Any]]:
    conn = get_connection(request.app.state.db_path)
    try:
        rows = conn.execute(
            "SELECT * FROM exercise_item ORDER BY is_built_in DESC, rowid ASC"
        ).fetchall()
        return [serialize_exercise(r) for r in rows]
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Study Sessions
# ---------------------------------------------------------------------------


class CreateSessionRequest(BaseModel):
    id: str | None = None
    userId: str
    source: str
    status: str = "running"
    plannedFocusSeconds: StrictInt
    elapsedFocusSeconds: StrictInt = 0
    startedAt: str | None = None
    endedAt: str | None = None


class PatchSessionRequest(BaseModel):
    status: str | None = None
    elapsedFocusSeconds: StrictInt | None = None
    startedAt: str | None = None
    endedAt: str | None = None


@business_router.get("/sessions")
def list_sessions(
    request: Request,
    userId: str = Query(...),
    source: str = Query(...),
    from_param: str | None = Query(default=None, alias="from"),
    to_param: str | None = Query(default=None, alias="to"),
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> list[dict[str, Any]]:
    _validate_source(source)
    from_date = _parse_date_param(from_param, "from")
    to_date = _parse_date_param(to_param, "to")
    if from_date and to_date and from_date > to_date:
        raise ApiError(400, "INVALID_ARGUMENT", "from 不能晚于 to")

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, userId, conn=conn)
        rows = conn.execute(
            """
            SELECT * FROM study_session
            WHERE user_id = ? AND source = ?
            ORDER BY created_at DESC, rowid DESC
            """,
            (userId, source),
        ).fetchall()
        result = []
        for row in rows:
            if from_date or to_date:
                day_str = to_shanghai_date_str(row["created_at"])
                if not _date_in_range(day_str, from_date, to_date):
                    continue
            result.append(_serialize_session(row))
        return result
    finally:
        conn.close()


@business_router.post("/sessions", status_code=201)
def create_session(
    body: CreateSessionRequest,
    request: Request,
    response: Response,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    _validate_source(body.source)
    if body.status not in VALID_SESSION_STATUSES:
        raise ApiError(400, "INVALID_ARGUMENT", "status 取值非法")
    if body.plannedFocusSeconds <= 0:
        raise ApiError(400, "INVALID_ARGUMENT", "plannedFocusSeconds 必须大于 0")
    if body.elapsedFocusSeconds < 0:
        raise ApiError(400, "INVALID_ARGUMENT", "elapsedFocusSeconds 不能小于 0")

    session_id = (body.id or "").strip() or str(uuid.uuid4())
    if len(session_id) > 64:
        raise ApiError(400, "INVALID_ARGUMENT", "id 长度不能超过 64")

    now = utc_now_iso()
    started_at = (
        _parse_and_normalize_ts(body.startedAt, "startedAt")
        if body.startedAt is not None
        else (now if body.status == "running" else None)
    )
    ended_at = (
        _parse_and_normalize_ts(body.endedAt, "endedAt")
        if body.endedAt is not None
        else (now if body.status in ("completed", "ended") else None)
    )

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, body.userId, conn=conn)

        existing = conn.execute(
            "SELECT * FROM study_session WHERE id = ?", (session_id,)
        ).fetchone()
        if existing is not None:
            authorize_user_scope(actor, existing["user_id"])
            if existing["user_id"] != body.userId:
                raise ApiError(403, "FORBIDDEN", "无权复用其他用户的会话 ID")
            response.status_code = 200
            return _serialize_session(existing)

        conn.execute(
            """
            INSERT INTO study_session (
                id, user_id, source, status, planned_focus_seconds,
                elapsed_focus_seconds, started_at, ended_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                session_id,
                body.userId,
                body.source,
                body.status,
                body.plannedFocusSeconds,
                body.elapsedFocusSeconds,
                started_at,
                ended_at,
                now,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM study_session WHERE id = ?", (session_id,)
        ).fetchone()
        assert row is not None
        return _serialize_session(row)
    finally:
        conn.close()


@business_router.patch("/sessions/{session_id}")
def patch_session(
    session_id: str,
    body: PatchSessionRequest,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    fields_set = body.model_fields_set
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM study_session WHERE id = ?", (session_id,)
        ).fetchone()
        if existing is None:
            raise ApiError(404, "NOT_FOUND", "专注会话不存在")

        authorize_user_scope(actor, existing["user_id"])

        current_status = existing["status"]
        if current_status in ("completed", "ended"):
            raise ApiError(
                409,
                "INVALID_TRANSITION",
                f"会话已处于终态（{current_status}），不可修改或回退",
            )

        new_status = current_status
        if "status" in fields_set and body.status is not None:
            if body.status not in VALID_SESSION_STATUSES:
                raise ApiError(400, "INVALID_ARGUMENT", "status 取值非法")
            if body.status not in ALLOWED_SESSION_TRANSITIONS[current_status]:
                raise ApiError(
                    409,
                    "INVALID_TRANSITION",
                    f"不允许的状态流转：{current_status} -> {body.status}",
                )
            new_status = body.status

        new_elapsed = int(existing["elapsed_focus_seconds"])
        if "elapsedFocusSeconds" in fields_set and body.elapsedFocusSeconds is not None:
            if body.elapsedFocusSeconds < 0:
                raise ApiError(400, "INVALID_ARGUMENT", "elapsedFocusSeconds 不能小于 0")
            new_elapsed = body.elapsedFocusSeconds

        now = utc_now_iso()
        new_started_at = existing["started_at"]
        if "startedAt" in fields_set:
            new_started_at = (
                _parse_and_normalize_ts(body.startedAt, "startedAt")
                if body.startedAt is not None
                else None
            )
        elif current_status == "idle" and new_status == "running" and new_started_at is None:
            new_started_at = now

        new_ended_at = existing["ended_at"]
        if "endedAt" in fields_set:
            new_ended_at = (
                _parse_and_normalize_ts(body.endedAt, "endedAt")
                if body.endedAt is not None
                else None
            )
        elif new_status in ("completed", "ended") and new_ended_at is None:
            new_ended_at = now

        conn.execute(
            """
            UPDATE study_session
            SET status = ?, elapsed_focus_seconds = ?, started_at = ?,
                ended_at = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, new_elapsed, new_started_at, new_ended_at, now, session_id),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM study_session WHERE id = ?", (session_id,)
        ).fetchone()
        assert row is not None
        return _serialize_session(row)
    finally:
        conn.close()


@business_router.delete("/sessions/{session_id}", status_code=204)
def delete_session(
    session_id: str,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> Response:
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM study_session WHERE id = ?", (session_id,)
        ).fetchone()
        if existing is None:
            return Response(status_code=204)

        authorize_user_scope(actor, existing["user_id"])

        # Collect activities associated with this session or any of its reminders
        affected_rows = conn.execute(
            """
            SELECT id FROM activity_record
            WHERE session_id = ?
               OR reminder_id IN (SELECT id FROM reminder_log WHERE session_id = ?)
            """,
            (session_id, session_id),
        ).fetchall()
        affected_ids = [r["id"] for r in affected_rows]

        # Delete session: FKs cascade reminder_log and SET NULL on activity_record
        conn.execute("DELETE FROM study_session WHERE id = ?", (session_id,))

        if affected_ids:
            now = utc_now_iso()
            placeholders = ",".join("?" for _ in affected_ids)
            conn.execute(
                f"""
                UPDATE activity_record
                SET session_id = NULL, reminder_id = NULL, updated_at = ?
                WHERE id IN ({placeholders})
                """,
                [now, *affected_ids],
            )

        conn.commit()
        return Response(status_code=204)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Reminder Logs
# ---------------------------------------------------------------------------


class CreateReminderRequest(BaseModel):
    id: str | None = None
    userId: str
    sessionId: str
    source: str
    roundNo: StrictInt
    attemptNo: StrictInt = 1
    action: str
    triggeredAt: str
    respondedAt: str


@business_router.get("/reminders")
def list_reminders(
    request: Request,
    userId: str = Query(...),
    source: str = Query(...),
    sessionId: str | None = Query(default=None),
    from_param: str | None = Query(default=None, alias="from"),
    to_param: str | None = Query(default=None, alias="to"),
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> list[dict[str, Any]]:
    _validate_source(source)
    from_date = _parse_date_param(from_param, "from")
    to_date = _parse_date_param(to_param, "to")
    if from_date and to_date and from_date > to_date:
        raise ApiError(400, "INVALID_ARGUMENT", "from 不能晚于 to")

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, userId, conn=conn)
        if sessionId:
            rows = conn.execute(
                """
                SELECT * FROM reminder_log
                WHERE user_id = ? AND source = ? AND session_id = ?
                ORDER BY triggered_at DESC, rowid DESC
                """,
                (userId, source, sessionId),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT * FROM reminder_log
                WHERE user_id = ? AND source = ?
                ORDER BY triggered_at DESC, rowid DESC
                """,
                (userId, source),
            ).fetchall()
        result = []
        for row in rows:
            if from_date or to_date:
                day_str = to_shanghai_date_str(row["triggered_at"])
                if not _date_in_range(day_str, from_date, to_date):
                    continue
            result.append(_serialize_reminder(row))
        return result
    finally:
        conn.close()


@business_router.post("/reminders", status_code=201)
def create_reminder(
    body: CreateReminderRequest,
    request: Request,
    response: Response,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    _validate_source(body.source)
    if body.action not in VALID_REMINDER_ACTIONS:
        raise ApiError(400, "INVALID_ARGUMENT", "action 必须为 accept、snooze 或 skip")
    if body.roundNo < 1:
        raise ApiError(400, "INVALID_ARGUMENT", "roundNo 必须大于等于 1")
    if body.attemptNo < 1:
        raise ApiError(400, "INVALID_ARGUMENT", "attemptNo 必须大于等于 1")

    reminder_id = (body.id or "").strip() or str(uuid.uuid4())
    if len(reminder_id) > 64:
        raise ApiError(400, "INVALID_ARGUMENT", "id 长度不能超过 64")

    triggered_at = _parse_and_normalize_ts(body.triggeredAt, "triggeredAt")
    responded_at = _parse_and_normalize_ts(body.respondedAt, "respondedAt")

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, body.userId, conn=conn)

        # Idempotent lookup by (session_id, round_no, attempt_no)
        existing = conn.execute(
            """
            SELECT * FROM reminder_log
            WHERE session_id = ? AND round_no = ? AND attempt_no = ?
            """,
            (body.sessionId, body.roundNo, body.attemptNo),
        ).fetchone()
        if existing is not None:
            authorize_user_scope(actor, existing["user_id"])
            if existing["user_id"] != body.userId:
                raise ApiError(403, "FORBIDDEN", "无权操作其他用户的提醒记录")
            response.status_code = 200
            return _serialize_reminder(existing)

        # Also check idempotency by id if provided
        existing_by_id = conn.execute(
            "SELECT * FROM reminder_log WHERE id = ?", (reminder_id,)
        ).fetchone()
        if existing_by_id is not None:
            authorize_user_scope(actor, existing_by_id["user_id"])
            if existing_by_id["user_id"] != body.userId:
                raise ApiError(403, "FORBIDDEN", "无权复用其他用户的提醒 ID")
            response.status_code = 200
            return _serialize_reminder(existing_by_id)

        # Validate parent session exists and belongs to this user/source
        session_row = conn.execute(
            "SELECT * FROM study_session WHERE id = ?", (body.sessionId,)
        ).fetchone()
        if session_row is None:
            raise ApiError(404, "NOT_FOUND", "关联的专注会话不存在")
        if session_row["user_id"] != body.userId:
            raise ApiError(403, "FORBIDDEN", "关联的专注会话不属于当前用户")
        if session_row["source"] != body.source:
            raise ApiError(400, "INVALID_ARGUMENT", "提醒 source 与所属会话 source 不一致")

        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO reminder_log (
                id, user_id, session_id, source, round_no, attempt_no,
                action, triggered_at, responded_at, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                reminder_id,
                body.userId,
                body.sessionId,
                body.source,
                body.roundNo,
                body.attemptNo,
                body.action,
                triggered_at,
                responded_at,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM reminder_log WHERE id = ?", (reminder_id,)
        ).fetchone()
        assert row is not None
        return _serialize_reminder(row)
    finally:
        conn.close()


@business_router.delete("/reminders/{reminder_id}", status_code=204)
def delete_reminder(
    reminder_id: str,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> Response:
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM reminder_log WHERE id = ?", (reminder_id,)
        ).fetchone()
        if existing is None:
            return Response(status_code=204)

        authorize_user_scope(actor, existing["user_id"])

        affected = conn.execute(
            "SELECT id FROM activity_record WHERE reminder_id = ?", (reminder_id,)
        ).fetchall()
        affected_ids = [r["id"] for r in affected]

        conn.execute("DELETE FROM reminder_log WHERE id = ?", (reminder_id,))

        if affected_ids:
            now = utc_now_iso()
            placeholders = ",".join("?" for _ in affected_ids)
            conn.execute(
                f"UPDATE activity_record SET reminder_id = NULL, updated_at = ? WHERE id IN ({placeholders})",
                [now, *affected_ids],
            )

        conn.commit()
        return Response(status_code=204)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Activity Records
# ---------------------------------------------------------------------------


class CreateActivityRequest(BaseModel):
    id: str | None = None
    userId: str
    source: str
    sessionId: str | None = None
    reminderId: str | None = None
    exerciseId: str
    exerciseTitle: str | None = None
    startedAt: str
    completedAt: str | None = None
    durationSeconds: StrictInt


class PatchActivityRequest(BaseModel):
    exerciseId: str | None = None
    exerciseTitle: str | None = None
    startedAt: str | None = None
    completedAt: str | None = None
    durationSeconds: StrictInt | None = None


@business_router.get("/activities")
def list_activities(
    request: Request,
    userId: str = Query(...),
    source: str = Query(...),
    from_param: str | None = Query(default=None, alias="from"),
    to_param: str | None = Query(default=None, alias="to"),
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> list[dict[str, Any]]:
    _validate_source(source)
    from_date = _parse_date_param(from_param, "from")
    to_date = _parse_date_param(to_param, "to")
    if from_date and to_date and from_date > to_date:
        raise ApiError(400, "INVALID_ARGUMENT", "from 不能晚于 to")

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, userId, conn=conn)
        rows = conn.execute(
            """
            SELECT * FROM activity_record
            WHERE user_id = ? AND source = ?
            ORDER BY (completed_at IS NULL) ASC, completed_at DESC, created_at DESC, rowid DESC
            """,
            (userId, source),
        ).fetchall()
        result = []
        for row in rows:
            if from_date or to_date:
                anchor = row["completed_at"] or row["created_at"]
                day_str = to_shanghai_date_str(anchor)
                if not _date_in_range(day_str, from_date, to_date):
                    continue
            result.append(_serialize_activity(row))
        return result
    finally:
        conn.close()


@business_router.post("/activities", status_code=201)
def create_activity(
    body: CreateActivityRequest,
    request: Request,
    response: Response,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    _validate_source(body.source)
    if body.durationSeconds < 0:
        raise ApiError(400, "INVALID_ARGUMENT", "durationSeconds 不能小于 0")

    activity_id = (body.id or "").strip() or str(uuid.uuid4())
    if len(activity_id) > 64:
        raise ApiError(400, "INVALID_ARGUMENT", "id 长度不能超过 64")

    started_at = _parse_and_normalize_ts(body.startedAt, "startedAt")
    completed_at = (
        _parse_and_normalize_ts(body.completedAt, "completedAt")
        if body.completedAt is not None
        else None
    )
    if completed_at is not None and parse_iso_datetime(completed_at) < parse_iso_datetime(started_at):
        raise ApiError(400, "INVALID_ARGUMENT", "completedAt 不能早于 startedAt")

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, body.userId, conn=conn)

        # Idempotent by id
        existing = conn.execute(
            "SELECT * FROM activity_record WHERE id = ?", (activity_id,)
        ).fetchone()
        if existing is not None:
            authorize_user_scope(actor, existing["user_id"])
            if existing["user_id"] != body.userId:
                raise ApiError(403, "FORBIDDEN", "无权复用其他用户的活动记录 ID")
            response.status_code = 200
            return _serialize_activity(existing)

        # Idempotent by non-null reminderId
        if body.reminderId is not None:
            existing_rem = conn.execute(
                "SELECT * FROM activity_record WHERE reminder_id = ?",
                (body.reminderId,),
            ).fetchone()
            if existing_rem is not None:
                authorize_user_scope(actor, existing_rem["user_id"])
                if existing_rem["user_id"] != body.userId:
                    raise ApiError(403, "FORBIDDEN", "无权关联其他用户的提醒记录")
                response.status_code = 200
                return _serialize_activity(existing_rem)

        # Validate exerciseId
        ex_row = conn.execute(
            "SELECT * FROM exercise_item WHERE id = ?", (body.exerciseId,)
        ).fetchone()
        if ex_row is None:
            raise ApiError(400, "INVALID_ARGUMENT", "指定的微运动动作不存在")

        exercise_title = (body.exerciseTitle or "").strip() or ex_row["title"]
        if len(exercise_title) > 80:
            raise ApiError(400, "INVALID_ARGUMENT", "exerciseTitle 长度不能超过 80")

        # Validate optional sessionId and reminderId references
        if body.sessionId is not None:
            sess_row = conn.execute(
                "SELECT * FROM study_session WHERE id = ?", (body.sessionId,)
            ).fetchone()
            if sess_row is None:
                raise ApiError(400, "INVALID_ARGUMENT", "关联的专注会话不存在")
            if sess_row["user_id"] != body.userId:
                raise ApiError(403, "FORBIDDEN", "关联的专注会话不属于当前用户")

        if body.reminderId is not None:
            rem_row = conn.execute(
                "SELECT * FROM reminder_log WHERE id = ?", (body.reminderId,)
            ).fetchone()
            if rem_row is None:
                raise ApiError(400, "INVALID_ARGUMENT", "关联的提醒日志不存在")
            if rem_row["user_id"] != body.userId:
                raise ApiError(403, "FORBIDDEN", "关联的提醒日志不属于当前用户")

        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO activity_record (
                id, user_id, source, session_id, reminder_id,
                exercise_id, exercise_title, started_at, completed_at,
                duration_seconds, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                activity_id,
                body.userId,
                body.source,
                body.sessionId,
                body.reminderId,
                body.exerciseId,
                exercise_title,
                started_at,
                completed_at,
                body.durationSeconds,
                now,
                now,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM activity_record WHERE id = ?", (activity_id,)
        ).fetchone()
        assert row is not None
        return _serialize_activity(row)
    finally:
        conn.close()


@business_router.patch("/activities/{activity_id}")
def patch_activity(
    activity_id: str,
    body: PatchActivityRequest,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    fields_set = body.model_fields_set
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM activity_record WHERE id = ?", (activity_id,)
        ).fetchone()
        if existing is None:
            raise ApiError(404, "NOT_FOUND", "活动记录不存在")

        authorize_user_scope(actor, existing["user_id"])

        new_exercise_id = existing["exercise_id"]
        new_exercise_title = existing["exercise_title"]
        if "exerciseId" in fields_set:
            if not body.exerciseId:
                raise ApiError(400, "INVALID_ARGUMENT", "exerciseId 不能为空")
            ex_row = conn.execute(
                "SELECT * FROM exercise_item WHERE id = ?", (body.exerciseId,)
            ).fetchone()
            if ex_row is None:
                raise ApiError(400, "INVALID_ARGUMENT", "指定的微运动动作不存在")
            new_exercise_id = body.exerciseId
            # Sync title automatically if exerciseTitle not explicitly passed
            if "exerciseTitle" not in fields_set or body.exerciseTitle is None:
                new_exercise_title = ex_row["title"]

        if "exerciseTitle" in fields_set and body.exerciseTitle is not None:
            cleaned = body.exerciseTitle.strip()
            if not cleaned or len(cleaned) > 80:
                raise ApiError(400, "INVALID_ARGUMENT", "exerciseTitle 长度须在 1~80 之间")
            new_exercise_title = cleaned

        new_started_at = existing["started_at"]
        if "startedAt" in fields_set:
            if body.startedAt is None:
                raise ApiError(400, "INVALID_ARGUMENT", "startedAt 不能为空")
            new_started_at = _parse_and_normalize_ts(body.startedAt, "startedAt")

        new_completed_at = existing["completed_at"]
        if "completedAt" in fields_set:
            new_completed_at = (
                _parse_and_normalize_ts(body.completedAt, "completedAt")
                if body.completedAt is not None
                else None
            )

        if new_completed_at is not None and parse_iso_datetime(new_completed_at) < parse_iso_datetime(new_started_at):
            raise ApiError(400, "INVALID_ARGUMENT", "completedAt 不能早于 startedAt")

        new_duration = int(existing["duration_seconds"])
        if "durationSeconds" in fields_set:
            if body.durationSeconds is None or body.durationSeconds < 0:
                raise ApiError(400, "INVALID_ARGUMENT", "durationSeconds 必须大于等于 0")
            new_duration = body.durationSeconds

        now = utc_now_iso()
        conn.execute(
            """
            UPDATE activity_record
            SET exercise_id = ?, exercise_title = ?, started_at = ?,
                completed_at = ?, duration_seconds = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                new_exercise_id,
                new_exercise_title,
                new_started_at,
                new_completed_at,
                new_duration,
                now,
                activity_id,
            ),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM activity_record WHERE id = ?", (activity_id,)
        ).fetchone()
        assert row is not None
        return _serialize_activity(row)
    finally:
        conn.close()


@business_router.delete("/activities/{activity_id}", status_code=204)
def delete_activity(
    activity_id: str,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> Response:
    conn = get_connection(request.app.state.db_path)
    try:
        existing = conn.execute(
            "SELECT * FROM activity_record WHERE id = ?", (activity_id,)
        ).fetchone()
        if existing is None:
            return Response(status_code=204)

        authorize_user_scope(actor, existing["user_id"])
        conn.execute("DELETE FROM activity_record WHERE id = ?", (activity_id,))
        conn.commit()
        return Response(status_code=204)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Daily Stats (Asia/Shanghai UTC+8 natural day)
# ---------------------------------------------------------------------------


@business_router.get("/stats/daily")
def get_daily_stats(
    request: Request,
    userId: str = Query(...),
    source: str = Query(...),
    from_param: str | None = Query(default=None, alias="from"),
    to_param: str | None = Query(default=None, alias="to"),
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> list[dict[str, Any]]:
    _validate_source(source)
    today_sh = datetime.now(timezone.utc).astimezone(SHANGHAI_TZ).date()

    from_date = _parse_date_param(from_param, "from")
    to_date = _parse_date_param(to_param, "to")
    if from_date is None and to_date is None:
        to_date = today_sh
        from_date = to_date - timedelta(days=6)
    elif from_date is None and to_date is not None:
        from_date = to_date - timedelta(days=6)
    elif from_date is not None and to_date is None:
        to_date = max(from_date, today_sh)

    assert from_date is not None and to_date is not None
    if from_date > to_date:
        raise ApiError(400, "INVALID_ARGUMENT", "from 不能晚于 to")
    if (to_date - from_date).days > 366:
        raise ApiError(400, "INVALID_ARGUMENT", "统计区间不能超过 366 天")

    buckets: dict[str, dict[str, Any]] = {}
    cursor = from_date
    while cursor <= to_date:
        key = cursor.isoformat()
        buckets[key] = {
            "date": key,
            "focusSeconds": 0,
            "focusSessionCount": 0,
            "completedBreakCount": 0,
            "skippedBreakCount": 0,
            "snoozedBreakCount": 0,
            "breakCompletionRate": None,
        }
        cursor += timedelta(days=1)

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, userId, conn=conn)

        # 1. Focus sessions (ended_at in UTC+8 day, completed|ended, elapsed > 0)
        sessions = conn.execute(
            """
            SELECT elapsed_focus_seconds, ended_at FROM study_session
            WHERE user_id = ? AND source = ?
              AND status IN ('completed', 'ended')
              AND elapsed_focus_seconds > 0
              AND ended_at IS NOT NULL
            """,
            (userId, source),
        ).fetchall()
        for s in sessions:
            day_key = to_shanghai_date_str(s["ended_at"])
            if day_key in buckets:
                buckets[day_key]["focusSeconds"] += int(s["elapsed_focus_seconds"])
                buckets[day_key]["focusSessionCount"] += 1

        # 2. Completed activities (completed_at IS NOT NULL, grouped by UTC+8 day)
        activities = conn.execute(
            """
            SELECT completed_at FROM activity_record
            WHERE user_id = ? AND source = ? AND completed_at IS NOT NULL
            """,
            (userId, source),
        ).fetchall()
        for a in activities:
            day_key = to_shanghai_date_str(a["completed_at"])
            if day_key in buckets:
                buckets[day_key]["completedBreakCount"] += 1

        # 3. Skipped & snoozed reminders (grouped by triggered_at UTC+8 day)
        reminders = conn.execute(
            """
            SELECT action, triggered_at FROM reminder_log
            WHERE user_id = ? AND source = ? AND action IN ('skip', 'snooze')
            """,
            (userId, source),
        ).fetchall()
        for r in reminders:
            day_key = to_shanghai_date_str(r["triggered_at"])
            if day_key in buckets:
                if r["action"] == "skip":
                    buckets[day_key]["skippedBreakCount"] += 1
                elif r["action"] == "snooze":
                    buckets[day_key]["snoozedBreakCount"] += 1
    finally:
        conn.close()

    # Compute breakCompletionRate = completed / (completed + skipped); snooze excluded
    result: list[dict[str, Any]] = []
    for day_key in sorted(buckets.keys()):
        b = buckets[day_key]
        denom = b["completedBreakCount"] + b["skippedBreakCount"]
        b["breakCompletionRate"] = (
            b["completedBreakCount"] / denom if denom > 0 else None
        )
        result.append(b)
    return result


# ---------------------------------------------------------------------------
# User Feedbacks
# ---------------------------------------------------------------------------


class CreateFeedbackRequest(BaseModel):
    id: str | None = None
    userId: str | None = None
    source: str
    rating: StrictInt | None = None
    content: str


@business_router.get("/feedbacks")
def list_feedbacks(
    request: Request,
    source: str = Query(...),
    userId: str | None = Query(default=None),
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> list[dict[str, Any]]:
    _validate_source(source)
    conn = get_connection(request.app.state.db_path)
    try:
        if userId is None:
            if actor is None or actor.role != "admin":
                raise ApiError(403, "FORBIDDEN", "查询全部反馈需要管理员权限")
            rows = conn.execute(
                """
                SELECT * FROM user_feedback
                WHERE source = ?
                ORDER BY created_at DESC, rowid DESC
                """,
                (source,),
            ).fetchall()
        else:
            authorize_user_scope(actor, userId, conn=conn)
            rows = conn.execute(
                """
                SELECT * FROM user_feedback
                WHERE user_id = ? AND source = ?
                ORDER BY created_at DESC, rowid DESC
                """,
                (userId, source),
            ).fetchall()
        return [serialize_feedback(r) for r in rows]
    finally:
        conn.close()


@business_router.post("/feedbacks", status_code=201)
def create_feedback(
    body: CreateFeedbackRequest,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    _validate_source(body.source)
    content = (body.content or "").strip()
    if not content:
        raise ApiError(400, "INVALID_ARGUMENT", "反馈内容不能为空")
    if len(content) > 1000:
        raise ApiError(400, "INVALID_ARGUMENT", "反馈内容不能超过 1000 字")
    if body.rating is not None and not (1 <= body.rating <= 5):
        raise ApiError(400, "INVALID_ARGUMENT", "评分必须在 1~5 之间")

    feedback_id = (body.id or "").strip() or str(uuid.uuid4())
    if len(feedback_id) > 64:
        raise ApiError(400, "INVALID_ARGUMENT", "id 长度不能超过 64")

    conn = get_connection(request.app.state.db_path)
    try:
        effective_user_id: str | None = body.userId
        if actor is not None:
            if effective_user_id is None:
                effective_user_id = actor.id
            elif effective_user_id != actor.id:
                raise ApiError(403, "FORBIDDEN", "不能代表其他用户提交反馈")
        else:
            if effective_user_id is not None:
                if not is_guest_user_id(effective_user_id):
                    raise ApiError(401, "UNAUTHORIZED", "以注册用户身份提交反馈需要先登录")
                ensure_guest_user(conn, effective_user_id)

        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO user_feedback (id, user_id, source, rating, content, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (feedback_id, effective_user_id, body.source, body.rating, content, now),
        )
        conn.commit()
        row = conn.execute(
            "SELECT * FROM user_feedback WHERE id = ?", (feedback_id,)
        ).fetchone()
        assert row is not None
        return serialize_feedback(row)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Isolated Data Reset / Clear
# ---------------------------------------------------------------------------


class ResetDataRequest(BaseModel):
    source: str
    action: str


@business_router.get("/users/{user_id}/demo-state")
def get_demo_state(
    user_id: str,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, user_id, conn=conn)
        state = get_user_demo_state(conn, user_id)
        conn.commit()
        return {"userId": user_id, "demoDataState": state}
    finally:
        conn.close()


@business_router.post("/users/{user_id}/data/reset")
def reset_user_data(
    user_id: str,
    body: ResetDataRequest,
    request: Request,
    actor: AuthenticatedUser | None = Depends(get_optional_actor),
) -> dict[str, Any]:
    pair = (body.source, body.action)
    if pair not in (("demo", "reseed"), ("demo", "clear"), ("normal", "clear")):
        raise ApiError(
            400,
            "INVALID_RESET_ACTION",
            f"不支持的重置操作组合：source={body.source}, action={body.action}",
        )

    conn = get_connection(request.app.state.db_path)
    try:
        authorize_user_scope(actor, user_id, conn=conn)

        if pair == ("demo", "reseed"):
            reseed_demo_data_for_user(conn, user_id)
        else:
            target_source = body.source
            conn.execute(
                "DELETE FROM activity_record WHERE user_id = ? AND source = ?",
                (user_id, target_source),
            )
            conn.execute(
                "DELETE FROM reminder_log WHERE user_id = ? AND source = ?",
                (user_id, target_source),
            )
            conn.execute(
                "DELETE FROM study_session WHERE user_id = ? AND source = ?",
                (user_id, target_source),
            )
            conn.execute(
                "DELETE FROM user_feedback WHERE user_id = ? AND source = ?",
                (user_id, target_source),
            )
            if target_source == "demo":
                set_user_demo_state(conn, user_id, "cleared")

        conn.commit()
        return {"ok": True, "source": body.source, "action": body.action}
    finally:
        conn.close()
