"""校验 schema.sql 在临时 SQLite 数据库中的完整加载结果与结构契约。"""

from __future__ import annotations

from helpers import EXPECTED_INDEXES, EXPECTED_TABLES, fetch_scalar


def test_schema_loaded_into_temp_database_with_foreign_keys_enabled(conn, db_file, tmp_path):
    assert db_file.exists()
    assert db_file.parent == tmp_path
    assert fetch_scalar(conn, "PRAGMA foreign_keys") == 1
    table_count = fetch_scalar(
        conn,
        "SELECT COUNT(*) FROM sqlite_master "
        "WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    )
    assert table_count == 7


def test_all_seven_tables_created_with_exact_names(conn):
    rows = conn.execute(
        "SELECT name FROM sqlite_master "
        "WHERE type = 'table' AND name NOT LIKE 'sqlite_%' "
        "ORDER BY name"
    ).fetchall()
    table_names = [row["name"] for row in rows]
    assert table_names == EXPECTED_TABLES
    assert len(table_names) == 7


def test_expected_indexes_created(conn):
    rows = conn.execute(
        "SELECT name FROM sqlite_master "
        "WHERE type = 'index' AND name NOT LIKE 'sqlite_%' "
        "ORDER BY name"
    ).fetchall()
    index_names = [row["name"] for row in rows]
    assert index_names == EXPECTED_INDEXES


def _column_info(conn, table: str) -> dict[str, dict]:
    rows = conn.execute(f"PRAGMA table_info(`{table}`)").fetchall()
    return {row["name"]: dict(row) for row in rows}


def _foreign_key_actions(conn, table: str) -> dict[str, tuple[str, str]]:
    rows = conn.execute(f"PRAGMA foreign_key_list(`{table}`)").fetchall()
    return {
        row["from"]: (row["table"], row["on_delete"])
        for row in rows
    }


def _unique_column_sets(conn, table: str) -> list[tuple[str, ...]]:
    unique_sets: list[tuple[str, ...]] = []
    for index in conn.execute(f"PRAGMA index_list(`{table}`)").fetchall():
        if index["unique"]:
            columns = conn.execute(
                f"PRAGMA index_info(`{index['name']}`)"
            ).fetchall()
            unique_sets.append(tuple(column["name"] for column in columns))
    return unique_sets


def test_nullable_columns_match_contract(conn):
    activity = _column_info(conn, "activity_record")
    assert activity["session_id"]["notnull"] == 0
    assert activity["reminder_id"]["notnull"] == 0
    assert activity["completed_at"]["notnull"] == 0
    assert activity["exercise_id"]["notnull"] == 1
    assert activity["exercise_title"]["notnull"] == 1
    assert activity["duration_seconds"]["notnull"] == 1

    session = _column_info(conn, "study_session")
    assert session["started_at"]["notnull"] == 0
    assert session["ended_at"]["notnull"] == 0
    assert session["user_id"]["notnull"] == 1
    assert session["source"]["notnull"] == 1
    assert session["status"]["notnull"] == 1

    feedback = _column_info(conn, "user_feedback")
    assert feedback["user_id"]["notnull"] == 0
    assert feedback["rating"]["notnull"] == 0
    assert feedback["content"]["notnull"] == 1

    reminder = _column_info(conn, "reminder_log")
    assert reminder["session_id"]["notnull"] == 1
    assert reminder["action"]["notnull"] == 1


def test_foreign_key_actions_match_delete_semantics(conn):
    assert _foreign_key_actions(conn, "activity_record") == {
        "user_id": ("user", "CASCADE"),
        "session_id": ("study_session", "SET NULL"),
        "reminder_id": ("reminder_log", "SET NULL"),
        "exercise_id": ("exercise_item", "RESTRICT"),
    }
    assert _foreign_key_actions(conn, "reminder_log") == {
        "user_id": ("user", "CASCADE"),
        "session_id": ("study_session", "CASCADE"),
    }
    assert _foreign_key_actions(conn, "study_session") == {
        "user_id": ("user", "CASCADE"),
    }
    assert _foreign_key_actions(conn, "user_setting") == {
        "user_id": ("user", "CASCADE"),
    }
    assert _foreign_key_actions(conn, "user_feedback") == {
        "user_id": ("user", "SET NULL"),
    }


def test_unique_constraints_declared_in_schema(conn):
    assert ("session_id", "round_no", "attempt_no") in _unique_column_sets(conn, "reminder_log")
    assert ("reminder_id",) in _unique_column_sets(conn, "activity_record")
