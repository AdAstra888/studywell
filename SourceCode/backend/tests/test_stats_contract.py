"""按 docs/spec/data-and-api.md §4.2 统计口径校验删除/置空后的派生结果。"""

from __future__ import annotations

from helpers import (
    insert_activity,
    insert_exercise,
    insert_reminder,
    insert_session,
    insert_user,
)

STATS_SQL = """
SELECT
  (SELECT COALESCE(SUM(s.elapsed_focus_seconds), 0)
     FROM study_session AS s
    WHERE s.user_id = :user_id AND s.source = :source
      AND s.status IN ('completed', 'ended')
      AND s.elapsed_focus_seconds > 0
      AND date(s.ended_at, '+8 hours') = :day) AS focus_seconds,
  (SELECT COUNT(*)
     FROM study_session AS s
    WHERE s.user_id = :user_id AND s.source = :source
      AND s.status IN ('completed', 'ended')
      AND s.elapsed_focus_seconds > 0
      AND date(s.ended_at, '+8 hours') = :day) AS focus_session_count,
  (SELECT COUNT(*)
     FROM activity_record AS a
    WHERE a.user_id = :user_id AND a.source = :source
      AND a.completed_at IS NOT NULL
      AND date(a.completed_at, '+8 hours') = :day) AS completed_break_count,
  (SELECT COUNT(*)
     FROM reminder_log AS r
    WHERE r.user_id = :user_id AND r.source = :source
      AND r.action = 'skip'
      AND date(r.triggered_at, '+8 hours') = :day) AS skipped_break_count,
  (SELECT COUNT(*)
     FROM reminder_log AS r
    WHERE r.user_id = :user_id AND r.source = :source
      AND r.action = 'snooze'
      AND date(r.triggered_at, '+8 hours') = :day) AS snoozed_break_count
"""


def query_daily_stats(
    conn,
    day: str = "2026-12-17",
    user_id: str = "user-1",
    source: str = "normal",
) -> dict:
    row = conn.execute(
        STATS_SQL,
        {"day": day, "user_id": user_id, "source": source},
    ).fetchone()
    completed = row["completed_break_count"]
    skipped = row["skipped_break_count"]
    denominator = completed + skipped
    return {
        "focus_seconds": row["focus_seconds"],
        "focus_session_count": row["focus_session_count"],
        "completed_break_count": completed,
        "skipped_break_count": skipped,
        "snoozed_break_count": row["snoozed_break_count"],
        "break_completion_rate": None if denominator == 0 else completed / denominator,
    }


def _seed_stats_scenario(conn) -> None:
    insert_user(conn)
    insert_exercise(conn)
    insert_session(
        conn,
        "sess-1",
        status="completed",
        planned_focus_seconds=600,
        elapsed_focus_seconds=600,
        ended_at="2026-12-17 04:00:00",
    )
    insert_reminder(
        conn,
        "rem-accept",
        session_id="sess-1",
        round_no=1,
        attempt_no=1,
        action="accept",
        triggered_at="2026-12-17 04:00:00",
    )
    insert_reminder(
        conn,
        "rem-skip",
        session_id="sess-1",
        round_no=2,
        attempt_no=1,
        action="skip",
        triggered_at="2026-12-17 04:10:00",
    )
    insert_reminder(
        conn,
        "rem-snooze",
        session_id="sess-1",
        round_no=3,
        attempt_no=1,
        action="snooze",
        triggered_at="2026-12-17 04:20:00",
    )
    insert_activity(
        conn,
        "act-1",
        session_id="sess-1",
        reminder_id="rem-accept",
        started_at="2026-12-17 04:00:10",
        completed_at="2026-12-17 04:05:00",
        duration_seconds=20,
    )
    conn.commit()


def test_delete_session_keeps_completed_count_and_removes_focus_skip_snooze(conn):
    _seed_stats_scenario(conn)
    before = query_daily_stats(conn)
    assert before == {
        "focus_seconds": 600,
        "focus_session_count": 1,
        "completed_break_count": 1,
        "skipped_break_count": 1,
        "snoozed_break_count": 1,
        "break_completion_rate": 0.5,
    }

    conn.execute("DELETE FROM study_session WHERE id = ?", ("sess-1",))
    conn.commit()

    activity = conn.execute(
        "SELECT * FROM activity_record WHERE id = 'act-1'"
    ).fetchone()
    assert activity is not None
    assert activity["session_id"] is None
    assert activity["reminder_id"] is None
    assert activity["completed_at"] == "2026-12-17 04:05:00"

    after_session_delete = query_daily_stats(conn)
    assert after_session_delete == {
        "focus_seconds": 0,
        "focus_session_count": 0,
        "completed_break_count": 1,
        "skipped_break_count": 0,
        "snoozed_break_count": 0,
        "break_completion_rate": 1.0,
    }

    conn.execute("DELETE FROM activity_record WHERE id = ?", ("act-1",))
    conn.commit()
    after_activity_delete = query_daily_stats(conn)
    assert after_activity_delete == {
        "focus_seconds": 0,
        "focus_session_count": 0,
        "completed_break_count": 0,
        "skipped_break_count": 0,
        "snoozed_break_count": 0,
        "break_completion_rate": None,
    }


def test_delete_reminder_keeps_completion_and_focus_stats(conn):
    _seed_stats_scenario(conn)
    conn.execute("DELETE FROM reminder_log WHERE id = ?", ("rem-accept",))
    conn.commit()
    activity = conn.execute(
        "SELECT * FROM activity_record WHERE id = 'act-1'"
    ).fetchone()
    assert activity["reminder_id"] is None
    assert activity["session_id"] == "sess-1"
    assert activity["completed_at"] is not None

    stats = query_daily_stats(conn)
    assert stats == {
        "focus_seconds": 600,
        "focus_session_count": 1,
        "completed_break_count": 1,
        "skipped_break_count": 1,
        "snoozed_break_count": 1,
        "break_completion_rate": 0.5,
    }


def test_only_skipped_break_yields_zero_rate_not_null(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(
        conn,
        "sess-1",
        status="completed",
        planned_focus_seconds=300,
        elapsed_focus_seconds=300,
        ended_at="2026-12-17 04:00:00",
    )
    insert_reminder(
        conn,
        "rem-skip",
        session_id="sess-1",
        round_no=1,
        attempt_no=1,
        action="skip",
        triggered_at="2026-12-17 04:00:00",
    )
    conn.commit()
    stats = query_daily_stats(conn)
    assert stats == {
        "focus_seconds": 300,
        "focus_session_count": 1,
        "completed_break_count": 0,
        "skipped_break_count": 1,
        "snoozed_break_count": 0,
        "break_completion_rate": 0.0,
    }


def test_stats_query_isolates_users_and_sources(conn):
    insert_user(conn, "user-1")
    insert_user(conn, "user-2")
    insert_exercise(conn)

    insert_session(
        conn,
        "sess-u1-normal",
        user_id="user-1",
        source="normal",
        status="completed",
        planned_focus_seconds=600,
        elapsed_focus_seconds=600,
        ended_at="2026-12-17 04:00:00",
    )
    insert_reminder(
        conn,
        "rem-u1-normal",
        user_id="user-1",
        session_id="sess-u1-normal",
        source="normal",
        action="accept",
        triggered_at="2026-12-17 04:00:00",
    )
    insert_activity(
        conn,
        "act-u1-normal",
        user_id="user-1",
        source="normal",
        session_id="sess-u1-normal",
        reminder_id="rem-u1-normal",
        completed_at="2026-12-17 04:05:00",
    )

    insert_session(
        conn,
        "sess-u1-demo",
        user_id="user-1",
        source="demo",
        status="completed",
        planned_focus_seconds=300,
        elapsed_focus_seconds=300,
        ended_at="2026-12-17 05:00:00",
    )
    insert_reminder(
        conn,
        "rem-u1-demo",
        user_id="user-1",
        session_id="sess-u1-demo",
        source="demo",
        action="skip",
        triggered_at="2026-12-17 05:00:00",
    )

    insert_session(
        conn,
        "sess-u2-normal",
        user_id="user-2",
        source="normal",
        status="ended",
        planned_focus_seconds=900,
        elapsed_focus_seconds=900,
        ended_at="2026-12-17 06:00:00",
    )
    conn.commit()

    assert query_daily_stats(conn, user_id="user-1", source="normal") == {
        "focus_seconds": 600,
        "focus_session_count": 1,
        "completed_break_count": 1,
        "skipped_break_count": 0,
        "snoozed_break_count": 0,
        "break_completion_rate": 1.0,
    }
    assert query_daily_stats(conn, user_id="user-1", source="demo") == {
        "focus_seconds": 300,
        "focus_session_count": 1,
        "completed_break_count": 0,
        "skipped_break_count": 1,
        "snoozed_break_count": 0,
        "break_completion_rate": 0.0,
    }
    assert query_daily_stats(conn, user_id="user-2", source="normal") == {
        "focus_seconds": 900,
        "focus_session_count": 1,
        "completed_break_count": 0,
        "skipped_break_count": 0,
        "snoozed_break_count": 0,
        "break_completion_rate": None,
    }
