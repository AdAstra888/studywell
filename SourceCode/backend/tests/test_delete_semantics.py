"""校验删除级联与 SET NULL 语义，以及多条 NULL reminder_id 的唯一约束边界。"""

from __future__ import annotations

from helpers import (
    fetch_scalar,
    insert_activity,
    insert_exercise,
    insert_reminder,
    insert_session,
    insert_user,
)


def _seed_full_chain(conn) -> None:
    insert_user(conn, "user-1")
    insert_exercise(conn, "ex_eye_20_20_20")
    insert_session(
        conn,
        "sess-1",
        status="completed",
        planned_focus_seconds=2700,
        elapsed_focus_seconds=2700,
        ended_at="2026-12-17 04:00:00",
    )
    insert_reminder(
        conn,
        "rem-1",
        session_id="sess-1",
        round_no=1,
        attempt_no=1,
        action="accept",
    )
    insert_activity(
        conn,
        "act-1",
        session_id="sess-1",
        reminder_id="rem-1",
        completed_at="2026-12-17 04:00:30",
        duration_seconds=20,
    )
    conn.commit()


def test_delete_session_cascades_reminders_and_nulls_activity_links(conn):
    _seed_full_chain(conn)
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM study_session") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 1

    conn.execute("DELETE FROM study_session WHERE id = ?", ("sess-1",))
    conn.commit()

    assert fetch_scalar(conn, "SELECT COUNT(*) FROM study_session") == 0
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM reminder_log WHERE session_id = ?",
        ("sess-1",),
    ) == 0
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 0

    rows = conn.execute("SELECT * FROM activity_record").fetchall()
    assert len(rows) == 1
    activity = rows[0]
    assert activity["id"] == "act-1"
    assert activity["session_id"] is None
    assert activity["reminder_id"] is None
    assert activity["completed_at"] == "2026-12-17 04:00:30"
    assert activity["duration_seconds"] == 20
    assert activity["exercise_id"] == "ex_eye_20_20_20"
    assert activity["exercise_title"] == "20-20-20 护眼"
    assert activity["user_id"] == "user-1"

    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def test_delete_reminder_nulls_activity_reminder_and_preserves_session(conn):
    _seed_full_chain(conn)
    conn.execute("DELETE FROM reminder_log WHERE id = ?", ("rem-1",))
    conn.commit()

    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 0
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM study_session WHERE id = ?",
        ("sess-1",),
    ) == 1

    activity = conn.execute(
        "SELECT * FROM activity_record WHERE id = ?",
        ("act-1",),
    ).fetchone()
    assert activity is not None
    assert activity["reminder_id"] is None
    assert activity["session_id"] == "sess-1"
    assert activity["completed_at"] == "2026-12-17 04:00:30"
    assert activity["duration_seconds"] == 20
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []


def test_multiple_null_reminder_ids_do_not_trigger_unique_conflict(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(conn)
    insert_reminder(conn, reminder_id="rem-1")
    insert_activity(
        conn,
        activity_id="act-free-1",
        session_id=None,
        reminder_id=None,
    )
    insert_activity(
        conn,
        activity_id="act-free-2",
        session_id=None,
        reminder_id=None,
    )
    insert_activity(
        conn,
        activity_id="act-linked",
        session_id="sess-1",
        reminder_id="rem-1",
    )
    conn.commit()
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM activity_record WHERE reminder_id IS NULL",
    ) == 2

    # 删除提醒后，第三条活动记录的 reminder_id 也被置为 NULL，仍不触发唯一冲突。
    conn.execute("DELETE FROM reminder_log WHERE id = ?", ("rem-1",))
    conn.commit()
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM activity_record WHERE reminder_id IS NULL",
    ) == 3
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 3
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
