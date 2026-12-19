"""独立 SQLite 验收测试的常量与数据插入辅助函数。"""

from __future__ import annotations

import sqlite3

EXPECTED_TABLES = [
    "activity_record",
    "exercise_item",
    "reminder_log",
    "study_session",
    "user",
    "user_feedback",
    "user_setting",
]

EXPECTED_INDEXES = [
    "idx_activity_exercise",
    "idx_activity_session",
    "idx_activity_user_exercise",
    "idx_activity_user_source_completed",
    "idx_exercise_category",
    "idx_feedback_user_source_created",
    "idx_reminder_session",
    "idx_reminder_user_source_triggered",
    "idx_session_user_source_ended",
    "idx_session_user_status",
]


def fetch_scalar(conn: sqlite3.Connection, sql: str, params: tuple = ()):
    row = conn.execute(sql, params).fetchone()
    assert row is not None
    return row[0]


def insert_user(
    conn: sqlite3.Connection,
    user_id: str = "user-1",
    display_name: str = "测试学生",
) -> str:
    conn.execute(
        "INSERT INTO `user` (id, display_name) VALUES (?, ?)",
        (user_id, display_name),
    )
    return user_id


def insert_exercise(
    conn: sqlite3.Connection,
    exercise_id: str = "ex_eye_20_20_20",
    category: str = "eye",
    title: str = "20-20-20 护眼",
    duration_seconds: int = 20,
    demo_duration_seconds: int = 5,
) -> str:
    conn.execute(
        """
        INSERT INTO exercise_item
          (id, title, category, duration_seconds, demo_duration_seconds,
           scene_tip, steps_json, benefit, is_built_in)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, TRUE)
        """,
        (
            exercise_id,
            title,
            category,
            duration_seconds,
            demo_duration_seconds,
            "自习室远眺放松",
            '["向远处眺望 20 秒", "缓慢眨眼放松"]',
            "缓解长时间自习后的视疲劳",
        ),
    )
    return exercise_id


def insert_session(
    conn: sqlite3.Connection,
    session_id: str = "sess-1",
    user_id: str = "user-1",
    source: str = "normal",
    status: str = "completed",
    planned_focus_seconds: int = 2700,
    elapsed_focus_seconds: int = 2700,
    started_at: str = "2026-12-17 03:15:00",
    ended_at: str = "2026-12-17 04:00:00",
) -> str:
    conn.execute(
        """
        INSERT INTO study_session
          (id, user_id, source, status, planned_focus_seconds,
           elapsed_focus_seconds, started_at, ended_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            session_id,
            user_id,
            source,
            status,
            planned_focus_seconds,
            elapsed_focus_seconds,
            started_at,
            ended_at,
        ),
    )
    return session_id


def insert_reminder(
    conn: sqlite3.Connection,
    reminder_id: str = "rem-1",
    user_id: str = "user-1",
    session_id: str = "sess-1",
    source: str = "normal",
    round_no: int = 1,
    attempt_no: int = 1,
    action: str = "accept",
    triggered_at: str = "2026-12-17 04:00:00",
    responded_at: str = "2026-12-17 04:00:05",
) -> str:
    conn.execute(
        """
        INSERT INTO reminder_log
          (id, user_id, session_id, source, round_no, attempt_no,
           action, triggered_at, responded_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            reminder_id,
            user_id,
            session_id,
            source,
            round_no,
            attempt_no,
            action,
            triggered_at,
            responded_at,
        ),
    )
    return reminder_id


def insert_activity(
    conn: sqlite3.Connection,
    activity_id: str = "act-1",
    user_id: str = "user-1",
    source: str = "normal",
    session_id: str | None = "sess-1",
    reminder_id: str | None = "rem-1",
    exercise_id: str = "ex_eye_20_20_20",
    exercise_title: str = "20-20-20 护眼",
    started_at: str = "2026-12-17 04:00:10",
    completed_at: str | None = "2026-12-17 04:00:30",
    duration_seconds: int = 20,
) -> str:
    conn.execute(
        """
        INSERT INTO activity_record
          (id, user_id, source, session_id, reminder_id, exercise_id,
           exercise_title, started_at, completed_at, duration_seconds)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            activity_id,
            user_id,
            source,
            session_id,
            reminder_id,
            exercise_id,
            exercise_title,
            started_at,
            completed_at,
            duration_seconds,
        ),
    )
    return activity_id
