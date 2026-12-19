"""校验 schema.sql 的 CHECK / 枚举 / 范围 / 唯一 / 外键约束。"""

from __future__ import annotations

import sqlite3

import pytest

from helpers import (
    fetch_scalar,
    insert_activity,
    insert_exercise,
    insert_reminder,
    insert_session,
    insert_user,
)


@pytest.mark.parametrize("source", ["demo", "normal"])
def test_source_accepts_demo_and_normal_across_tables(conn, source):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(conn, session_id=f"sess-{source}", source=source)
    insert_reminder(
        conn,
        reminder_id=f"rem-{source}",
        session_id=f"sess-{source}",
        source=source,
    )
    insert_activity(
        conn,
        activity_id=f"act-{source}",
        session_id=f"sess-{source}",
        reminder_id=f"rem-{source}",
        source=source,
    )
    conn.execute(
        "INSERT INTO user_feedback (id, user_id, source, rating, content) "
        "VALUES (?, ?, ?, ?, ?)",
        (f"fb-{source}", "user-1", source, 5, "测试反馈"),
    )
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM study_session WHERE source = ?", (source,)) == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log WHERE source = ?", (source,)) == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record WHERE source = ?", (source,)) == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM user_feedback WHERE source = ?", (source,)) == 1


def test_source_check_rejects_invalid_value_in_all_tables(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(conn)
    insert_reminder(conn)
    invalid_statements = [
        (
            "study_session",
            "INSERT INTO study_session "
            "(id, user_id, source, status, planned_focus_seconds) "
            "VALUES ('sess-bad-source', 'user-1', 'other', 'idle', 60)",
        ),
        (
            "reminder_log",
            "INSERT INTO reminder_log "
            "(id, user_id, session_id, source, round_no, attempt_no, action, "
            "triggered_at, responded_at) "
            "VALUES ('rem-bad-source', 'user-1', 'sess-1', 'other', 9, 1, "
            "'accept', '2026-12-17 04:00:00', '2026-12-17 04:00:01')",
        ),
        (
            "activity_record",
            "INSERT INTO activity_record "
            "(id, user_id, source, exercise_id, exercise_title, started_at, "
            "duration_seconds) "
            "VALUES ('act-bad-source', 'user-1', 'other', 'ex_eye_20_20_20', "
            "'20-20-20 护眼', '2026-12-17 04:00:00', 5)",
        ),
        (
            "user_feedback",
            "INSERT INTO user_feedback (id, user_id, source, rating, content) "
            "VALUES ('fb-bad-source', 'user-1', 'other', 5, '测试反馈')",
        ),
    ]
    for table, sql in invalid_statements:
        with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
            conn.execute(sql)
        assert fetch_scalar(
            conn,
            f"SELECT COUNT(*) FROM `{table}` WHERE CAST(id AS TEXT) LIKE '%bad-source%'",
        ) == 0
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM study_session") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 0
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM user_feedback") == 0


def test_study_session_status_check_accepts_contract_values_and_rejects_unknown(conn):
    insert_user(conn)
    valid_statuses = ["idle", "running", "paused", "completed", "ended"]
    for index, status in enumerate(valid_statuses):
        insert_session(conn, session_id=f"sess-status-{index}", status=status)
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM study_session") == len(valid_statuses)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_session(conn, session_id="sess-bad-status", status="finished")


def test_study_session_numeric_checks(conn):
    insert_user(conn)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_session(conn, session_id="sess-zero-planned", planned_focus_seconds=0)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_session(conn, session_id="sess-negative-elapsed", elapsed_focus_seconds=-1)
    insert_session(
        conn,
        session_id="sess-min-values",
        planned_focus_seconds=1,
        elapsed_focus_seconds=0,
    )
    conn.commit()
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM study_session WHERE id = 'sess-min-values'",
    ) == 1


def test_reminder_log_action_check_accepts_contract_values_and_rejects_unknown(conn):
    insert_user(conn)
    insert_session(conn)
    for index, action in enumerate(["accept", "snooze", "skip"], start=1):
        insert_reminder(
            conn,
            reminder_id=f"rem-action-{action}",
            round_no=index,
            attempt_no=1,
            action=action,
        )
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 3
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_reminder(
            conn,
            reminder_id="rem-bad-action",
            round_no=9,
            attempt_no=1,
            action="dismiss",
        )


def test_reminder_log_round_and_attempt_must_be_positive(conn):
    insert_user(conn)
    insert_session(conn)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_reminder(conn, reminder_id="rem-round-zero", round_no=0, attempt_no=1)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_reminder(conn, reminder_id="rem-attempt-zero", round_no=1, attempt_no=0)


def test_exercise_item_category_enum_and_duration_checks(conn):
    valid_categories = ["cervical", "eye", "shoulder", "wrist", "ankle", "breathing"]
    for index, category in enumerate(valid_categories):
        insert_exercise(conn, exercise_id=f"ex-valid-{index}", category=category)
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM exercise_item") == len(valid_categories)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_exercise(conn, exercise_id="ex-bad-category", category="neck")
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_exercise(conn, exercise_id="ex-bad-duration", duration_seconds=0)
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_exercise(conn, exercise_id="ex-bad-demo-duration", demo_duration_seconds=0)


def test_user_setting_defaults_match_contract(conn):
    insert_user(conn)
    conn.execute("INSERT INTO user_setting (user_id) VALUES (?)", ("user-1",))
    conn.commit()
    row = conn.execute(
        "SELECT * FROM user_setting WHERE user_id = ?",
        ("user-1",),
    ).fetchone()
    assert row["normal_focus_minutes"] == 45
    assert row["normal_snooze_minutes"] == 5
    assert row["demo_focus_seconds"] == 10
    assert row["demo_snooze_seconds"] == 5
    assert row["reminder_enabled"] == 1
    assert row["sound_enabled"] == 1


@pytest.mark.parametrize(
    ("column", "value"),
    [
        ("normal_focus_minutes", 0),
        ("normal_focus_minutes", 181),
        ("normal_snooze_minutes", 0),
        ("normal_snooze_minutes", 61),
        ("demo_focus_seconds", 0),
        ("demo_focus_seconds", 601),
        ("demo_snooze_seconds", 0),
        ("demo_snooze_seconds", 301),
    ],
)
def test_user_setting_rejects_out_of_range_values(conn, column, value):
    insert_user(conn)
    conn.execute("INSERT INTO user_setting (user_id) VALUES (?)", ("user-1",))
    conn.commit()
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        conn.execute(
            f"UPDATE user_setting SET `{column}` = ? WHERE user_id = 'user-1'",
            (value,),
        )
    row = conn.execute(
        "SELECT * FROM user_setting WHERE user_id = 'user-1'"
    ).fetchone()
    assert row[column] != value


def test_user_setting_accepts_range_boundaries(conn):
    insert_user(conn)
    conn.execute("INSERT INTO user_setting (user_id) VALUES (?)", ("user-1",))
    for values in [(1, 1, 1, 1), (180, 60, 600, 300)]:
        conn.execute(
            "UPDATE user_setting SET normal_focus_minutes = ?, "
            "normal_snooze_minutes = ?, demo_focus_seconds = ?, "
            "demo_snooze_seconds = ? WHERE user_id = 'user-1'",
            values,
        )
    conn.commit()
    row = conn.execute(
        "SELECT * FROM user_setting WHERE user_id = 'user-1'"
    ).fetchone()
    assert (
        row["normal_focus_minutes"],
        row["normal_snooze_minutes"],
        row["demo_focus_seconds"],
        row["demo_snooze_seconds"],
    ) == (180, 60, 600, 300)


def test_activity_record_duration_must_be_non_negative(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_activity(
        conn,
        activity_id="act-zero-duration",
        session_id=None,
        reminder_id=None,
        duration_seconds=0,
    )
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 1
    with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
        insert_activity(
            conn,
            activity_id="act-negative-duration",
            session_id=None,
            reminder_id=None,
            duration_seconds=-1,
        )


def test_user_feedback_rating_and_content_checks(conn):
    insert_user(conn)
    # 游客反馈允许 user_id 为 NULL，评分允许为 NULL。
    conn.execute(
        "INSERT INTO user_feedback (id, user_id, source, rating, content) "
        "VALUES ('fb-guest', NULL, 'demo', NULL, '游客反馈')",
    )
    for index, rating in enumerate(range(1, 6), start=2):
        conn.execute(
            "INSERT INTO user_feedback (id, user_id, source, rating, content) "
            "VALUES (?, 'user-1', 'normal', ?, ?)",
            (f"fb-{index}", rating, "正常反馈"),
        )
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM user_feedback") == 6
    for bad_rating in (0, 6, -1):
        with pytest.raises(sqlite3.IntegrityError, match="CHECK constraint failed"):
            conn.execute(
                "INSERT INTO user_feedback (id, user_id, source, rating, content) "
                "VALUES ('fb-bad-rating', 'user-1', 'normal', ?, '反馈')",
                (bad_rating,),
            )
    with pytest.raises(sqlite3.IntegrityError, match="NOT NULL constraint failed"):
        conn.execute(
            "INSERT INTO user_feedback (id, user_id, source, rating, content) "
            "VALUES ('fb-null-content', 'user-1', 'normal', 5, NULL)",
        )


def test_reminder_unique_session_round_attempt_rejects_duplicate(conn):
    insert_user(conn)
    insert_session(conn)
    insert_reminder(conn, reminder_id="rem-1", round_no=1, attempt_no=1, action="accept")
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE constraint failed"):
        insert_reminder(conn, reminder_id="rem-duplicate", round_no=1, attempt_no=1, action="accept")
    # 同一轮延后重提醒 attempt_no 递增允许。
    insert_reminder(conn, reminder_id="rem-2", round_no=1, attempt_no=2, action="snooze")
    # 不同轮次允许。
    insert_reminder(conn, reminder_id="rem-3", round_no=2, attempt_no=1, action="skip")
    # 不同会话的同轮同次允许。
    insert_session(conn, session_id="sess-2")
    insert_reminder(
        conn,
        reminder_id="rem-4",
        session_id="sess-2",
        round_no=1,
        attempt_no=1,
        action="accept",
    )
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 4
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM reminder_log WHERE id = 'rem-duplicate'",
    ) == 0


def test_activity_unique_reminder_rejects_duplicate(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(conn)
    insert_reminder(conn)
    insert_activity(conn, activity_id="act-1", reminder_id="rem-1")
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE constraint failed"):
        insert_activity(conn, activity_id="act-2", reminder_id="rem-1")
    with pytest.raises(sqlite3.IntegrityError, match="UNIQUE constraint failed"):
        insert_activity(conn, activity_id="act-3", reminder_id="rem-1")
    conn.commit()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 1
    assert fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM activity_record WHERE reminder_id = 'rem-1'",
    ) == 1


def test_foreign_key_constraints_reject_orphan_rows(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(conn)
    insert_reminder(conn)
    orphan_statements = [
        (
            "user_setting -> user",
            "INSERT INTO user_setting (user_id) VALUES ('user-missing')",
        ),
        (
            "study_session -> user",
            "INSERT INTO study_session "
            "(id, user_id, source, status, planned_focus_seconds) "
            "VALUES ('sess-orphan', 'user-missing', 'normal', 'idle', 60)",
        ),
        (
            "reminder_log -> study_session",
            "INSERT INTO reminder_log "
            "(id, user_id, session_id, source, round_no, attempt_no, action, "
            "triggered_at, responded_at) "
            "VALUES ('rem-orphan-session', 'user-1', 'sess-missing', 'normal', "
            "1, 1, 'accept', '2026-12-17 04:00:00', '2026-12-17 04:00:01')",
        ),
        (
            "reminder_log -> user",
            "INSERT INTO reminder_log "
            "(id, user_id, session_id, source, round_no, attempt_no, action, "
            "triggered_at, responded_at) "
            "VALUES ('rem-orphan-user', 'user-missing', 'sess-1', 'normal', "
            "2, 1, 'accept', '2026-12-17 04:00:00', '2026-12-17 04:00:01')",
        ),
        (
            "activity_record -> study_session",
            "INSERT INTO activity_record "
            "(id, user_id, source, session_id, reminder_id, exercise_id, "
            "exercise_title, started_at, duration_seconds) "
            "VALUES ('act-orphan-session', 'user-1', 'normal', 'sess-missing', "
            "NULL, 'ex_eye_20_20_20', '20-20-20 护眼', "
            "'2026-12-17 04:00:00', 5)",
        ),
        (
            "activity_record -> reminder_log",
            "INSERT INTO activity_record "
            "(id, user_id, source, session_id, reminder_id, exercise_id, "
            "exercise_title, started_at, duration_seconds) "
            "VALUES ('act-orphan-reminder', 'user-1', 'normal', NULL, "
            "'rem-missing', 'ex_eye_20_20_20', '20-20-20 护眼', "
            "'2026-12-17 04:00:00', 5)",
        ),
        (
            "activity_record -> exercise_item",
            "INSERT INTO activity_record "
            "(id, user_id, source, session_id, reminder_id, exercise_id, "
            "exercise_title, started_at, duration_seconds) "
            "VALUES ('act-orphan-exercise', 'user-1', 'normal', NULL, NULL, "
            "'ex-missing', '20-20-20 护眼', '2026-12-17 04:00:00', 5)",
        ),
        (
            "activity_record -> user",
            "INSERT INTO activity_record "
            "(id, user_id, source, session_id, reminder_id, exercise_id, "
            "exercise_title, started_at, duration_seconds) "
            "VALUES ('act-orphan-user', 'user-missing', 'normal', NULL, NULL, "
            "'ex_eye_20_20_20', '20-20-20 护眼', '2026-12-17 04:00:00', 5)",
        ),
        (
            "user_feedback -> user",
            "INSERT INTO user_feedback (id, user_id, source, rating, content) "
            "VALUES ('fb-orphan', 'user-missing', 'normal', 5, '反馈')",
        ),
    ]
    for label, sql in orphan_statements:
        with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY constraint failed"):
            conn.execute(sql)
    assert conn.execute("PRAGMA foreign_key_check").fetchall() == []
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM user_setting") == 0
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM study_session") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM reminder_log") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 0
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM user_feedback") == 0


def test_delete_exercise_referenced_by_activity_is_restricted(conn):
    insert_user(conn)
    insert_exercise(conn)
    insert_session(conn)
    insert_reminder(conn)
    insert_activity(conn)
    conn.commit()
    with pytest.raises(sqlite3.IntegrityError, match="FOREIGN KEY constraint failed"):
        conn.execute("DELETE FROM exercise_item WHERE id = ?", ("ex_eye_20_20_20",))
    conn.rollback()
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM exercise_item") == 1
    assert fetch_scalar(conn, "SELECT COUNT(*) FROM activity_record") == 1
