"""SQLite database initialization, per-connection FK enforcement, migrations, and seeders."""

from __future__ import annotations

import json
import re
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import bcrypt

SHANGHAI_TZ = timezone(timedelta(hours=8))

BACKEND_ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = Path(__file__).resolve().parents[2]
SCHEMA_SQL_PATH = SOURCE_ROOT / "db" / "schema.sql"
DEFAULT_DB_PATH = BACKEND_ROOT / "data" / "studywell.db"

DEMO_USER_ID = "demo-user"
NORMAL_USER_ID = "normal-user"

VALID_SOURCES = ("demo", "normal")
VALID_SESSION_STATUSES = ("idle", "running", "paused", "completed", "ended")
VALID_REMINDER_ACTIONS = ("accept", "snooze", "skip")
VALID_EXERCISE_CATEGORIES = (
    "cervical",
    "eye",
    "shoulder",
    "wrist",
    "ankle",
    "breathing",
)

# 6 built-in micro-exercises strictly aligned with SourceCode/frontend/src/data/mockData.ts
DEFAULT_EXERCISES: list[dict[str, Any]] = [
    {
        "id": "ex_cervical_relax",
        "title": "颈椎放松",
        "category": "cervical",
        "duration_seconds": 60,
        "demo_duration_seconds": 5,
        "scene_tip": "坐在座位上即可完成，动作缓慢，不发出声响。",
        "steps": [
            "坐直，双肩自然下沉，眼睛平视前方。",
            "吸气时下巴缓慢向前画弧，感受颈后拉伸，保持 3 秒。",
            "缓慢回到正中，再完成左右侧屈各 1 次。",
            "全程配合缓慢呼吸，重复 2 轮；如出现头晕请立即停止。",
        ],
        "benefit": "放松长时间低头造成的颈后与颈侧紧张，缓解颈部僵硬。",
        "is_built_in": 1,
    },
    {
        "id": "ex_eye_20_20_20",
        "title": "20-20-20 护眼",
        "category": "eye",
        "duration_seconds": 20,
        "demo_duration_seconds": 5,
        "scene_tip": "无需起身，在座位上抬头即可完成，适合自习室与宿舍。",
        "steps": [
            "停下书写或屏幕操作，将视线从书本、屏幕移开。",
            "抬头看向约 6 米（20 英尺）外的远处物体。",
            "保持眨眼与自然呼吸，持续注视 20 秒。",
        ],
        "benefit": "帮助调节睫状肌、缓解视疲劳，是常用的 20-20-20 护眼法。",
        "is_built_in": 1,
    },
    {
        "id": "ex_shoulder_stretch",
        "title": "坐姿肩背拉伸",
        "category": "shoulder",
        "duration_seconds": 60,
        "demo_duration_seconds": 5,
        "scene_tip": "动作幅度小，坐着即可完成，不会打扰周围同学。",
        "steps": [
            "坐直，双手十指交叉，掌心向前上方推起。",
            "吸气时双臂上举，感受肩背向上延展，保持 5 秒。",
            "呼气时缓慢放下，双手轻拍肩胛区放松。",
            "重复 4 次，保持呼吸均匀。",
        ],
        "benefit": "激活肩背肌群，缓解久坐低头带来的圆肩与背部酸胀。",
        "is_built_in": 1,
    },
    {
        "id": "ex_wrist_flex",
        "title": "手腕舒展",
        "category": "wrist",
        "duration_seconds": 30,
        "demo_duration_seconds": 5,
        "scene_tip": "适合键盘、鼠标操作间隙完成，无声且不占空间。",
        "steps": [
            "双臂前伸，掌心向下，另一只手轻拉手指向下保持 5 秒。",
            "翻掌向上，轻拉手指向上保持 5 秒。",
            "缓慢握拳再张开，活动指关节 5 次。",
            "左右手交替进行。",
        ],
        "benefit": "放松前臂与腕部肌群，缓解打字、写字带来的手腕紧张。",
        "is_built_in": 1,
    },
    {
        "id": "ex_ankle_pump",
        "title": "坐姿踝泵/踮脚",
        "category": "ankle",
        "duration_seconds": 40,
        "demo_duration_seconds": 5,
        "scene_tip": "在座位上即可完成，桌面下活动脚踝，不影响他人。",
        "steps": [
            "坐直，双脚平放地面，膝盖与髋部保持约 90°。",
            "缓慢勾脚尖，感受小腿后侧拉伸，保持 3 秒。",
            "再缓慢踮起脚尖，感受小腿前侧发力，保持 3 秒。",
            "交替重复 6 次，促进下肢血液回流。",
        ],
        "benefit": "通过小腿肌肉泵促进下肢血液循环，减少久坐带来的下肢沉重感。",
        "is_built_in": 1,
    },
    {
        "id": "ex_breathing_444",
        "title": "4-4-4 深呼吸",
        "category": "breathing",
        "duration_seconds": 36,
        "demo_duration_seconds": 5,
        "scene_tip": "闭眼或垂目即可完成，安静无干扰，适合学习间隙调节状态。",
        "steps": [
            "坐直，双肩放松，用鼻子缓慢吸气 4 秒。",
            "屏息保持 4 秒，不要憋气过久。",
            "用嘴缓慢呼气 4 秒，感受肩颈下沉。",
            "重复 3 轮，如有不适请恢复自然呼吸。",
        ],
        "benefit": "放慢呼吸节奏，帮助从高强度学习状态中短暂恢复专注与平静。",
        "is_built_in": 1,
    },
]

DEFAULT_SETTING_VALUES: dict[str, Any] = {
    "normal_focus_minutes": 45,
    "normal_snooze_minutes": 5,
    "demo_focus_seconds": 10,
    "demo_snooze_seconds": 5,
    "reminder_enabled": 1,
    "sound_enabled": 1,
}


def utc_now_iso() -> str:
    """Return current UTC timestamp formatted as ISO 8601 with milliseconds and Z."""
    now = datetime.now(timezone.utc)
    return format_utc_iso(now)


def format_utc_iso(dt: datetime) -> str:
    """Normalize a datetime to UTC ISO 8601 string YYYY-MM-DDTHH:MM:SS.fffZ."""
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    ms = dt.microsecond // 1000
    return dt.strftime("%Y-%m-%dT%H:%M:%S") + f".{ms:03d}Z"


def parse_iso_datetime(value: str) -> datetime:
    """Parse an ISO 8601 timestamp string into an aware UTC datetime."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError("Empty timestamp")
    raw = value.strip()
    if raw.endswith("Z") or raw.endswith("z"):
        raw = raw[:-1] + "+00:00"
    dt = datetime.fromisoformat(raw)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def normalize_iso_timestamp(value: str) -> str:
    """Parse and return normalized UTC ISO 8601 string."""
    return format_utc_iso(parse_iso_datetime(value))


def to_shanghai_date_str(iso_ts: str) -> str:
    """Convert an ISO 8601 timestamp string to Asia/Shanghai (UTC+8) YYYY-MM-DD."""
    dt = parse_iso_datetime(iso_ts)
    return dt.astimezone(SHANGHAI_TZ).strftime("%Y-%m-%d")


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    if not password_hash:
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except ValueError:
        return False


def get_connection(db_path: str | Path) -> sqlite3.Connection:
    """Open a SQLite connection with PRAGMA foreign_keys = ON enforced immediately."""
    db_str = str(db_path)
    if db_str != ":memory:":
        Path(db_str).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_str, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    if db_str != ":memory:":
        conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def _make_schema_idempotent_for_sqlite(sql_text: str) -> str:
    """Convert CREATE INDEX to CREATE INDEX IF NOT EXISTS in-memory for SQLite idempotency."""
    return re.sub(
        r"\bCREATE\s+INDEX\s+(?!IF\s+NOT\s+EXISTS\b)",
        "CREATE INDEX IF NOT EXISTS ",
        sql_text,
        flags=re.IGNORECASE,
    )


def init_db(db_path: str | Path) -> None:
    """Idempotently initialize schema.sql, v2 auth migrations, and built-in exercises."""
    conn = get_connection(db_path)
    try:
        now = utc_now_iso()
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version TEXT PRIMARY KEY,
                applied_at TEXT NOT NULL
            );
            """
        )

        applied = {
            row["version"]
            for row in conn.execute("SELECT version FROM schema_migrations").fetchall()
        }

        if "v1_base_schema" not in applied:
            schema_sql = SCHEMA_SQL_PATH.read_text(encoding="utf-8")
            sqlite_sql = _make_schema_idempotent_for_sqlite(schema_sql)
            conn.executescript(sqlite_sql)
            # executescript resets connection transaction state; re-assert FK pragma
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.execute(
                "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                ("v1_base_schema", now),
            )
            conn.commit()

        if "v2_auth_columns" not in applied:
            cols = {
                row["name"]
                for row in conn.execute('PRAGMA table_info("user")').fetchall()
            }
            if "username" not in cols:
                conn.execute('ALTER TABLE "user" ADD COLUMN username TEXT;')
            if "password_hash" not in cols:
                conn.execute('ALTER TABLE "user" ADD COLUMN password_hash TEXT;')
            if "role" not in cols:
                conn.execute(
                    'ALTER TABLE "user" ADD COLUMN role TEXT NOT NULL DEFAULT \'student\' '
                    "CHECK (role IN ('student', 'admin'));"
                )
            if "is_active" not in cols:
                conn.execute(
                    'ALTER TABLE "user" ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1 '
                    "CHECK (is_active IN (0, 1));"
                )
            conn.execute(
                'CREATE UNIQUE INDEX IF NOT EXISTS idx_user_username_unique '
                'ON "user" (username) WHERE username IS NOT NULL;'
            )
            conn.execute(
                "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                ("v2_auth_columns", now),
            )
            conn.commit()

        if "v3_demo_data_state" not in applied:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS user_demo_state (
                    user_id TEXT PRIMARY KEY,
                    demo_data_state TEXT NOT NULL DEFAULT 'uninitialized'
                        CHECK (demo_data_state IN ('uninitialized', 'seeded', 'cleared')),
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES "user" (id) ON DELETE CASCADE
                );
                """
            )
            conn.execute(
                "INSERT OR IGNORE INTO schema_migrations (version, applied_at) VALUES (?, ?)",
                ("v3_demo_data_state", now),
            )
            conn.commit()

        # Seed the 6 built-in exercises idempotently
        for ex in DEFAULT_EXERCISES:
            conn.execute(
                """
                INSERT OR IGNORE INTO exercise_item (
                    id, title, category, duration_seconds, demo_duration_seconds,
                    scene_tip, steps_json, benefit, is_built_in
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ex["id"],
                    ex["title"],
                    ex["category"],
                    ex["duration_seconds"],
                    ex["demo_duration_seconds"],
                    ex["scene_tip"],
                    json.dumps(ex["steps"], ensure_ascii=False),
                    ex["benefit"],
                    ex["is_built_in"],
                ),
            )
        conn.commit()
    finally:
        conn.close()


def ensure_guest_user(conn: sqlite3.Connection, user_id: str) -> None:
    """Ensure a guest user row exists in the user table (username=NULL)."""
    now = utc_now_iso()
    if user_id == DEMO_USER_ID:
        display_name = "演示访客"
    elif user_id == NORMAL_USER_ID:
        display_name = "本地访客"
    else:
        display_name = user_id[:64]
    conn.execute(
        """
        INSERT OR IGNORE INTO "user" (
            id, display_name, created_at, updated_at, username, password_hash, role, is_active
        ) VALUES (?, ?, ?, ?, NULL, NULL, 'student', 1)
        """,
        (user_id, display_name, now, now),
    )


def ensure_user_setting(conn: sqlite3.Connection, user_id: str) -> sqlite3.Row:
    """Return existing user_setting row or create defaults if absent."""
    row = conn.execute(
        "SELECT * FROM user_setting WHERE user_id = ?", (user_id,)
    ).fetchone()
    if row is not None:
        return row
    now = utc_now_iso()
    conn.execute(
        """
        INSERT OR IGNORE INTO user_setting (
            user_id, normal_focus_minutes, normal_snooze_minutes,
            demo_focus_seconds, demo_snooze_seconds,
            reminder_enabled, sound_enabled, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            user_id,
            DEFAULT_SETTING_VALUES["normal_focus_minutes"],
            DEFAULT_SETTING_VALUES["normal_snooze_minutes"],
            DEFAULT_SETTING_VALUES["demo_focus_seconds"],
            DEFAULT_SETTING_VALUES["demo_snooze_seconds"],
            DEFAULT_SETTING_VALUES["reminder_enabled"],
            DEFAULT_SETTING_VALUES["sound_enabled"],
            now,
        ),
    )
    row = conn.execute(
        "SELECT * FROM user_setting WHERE user_id = ?", (user_id,)
    ).fetchone()
    assert row is not None
    return row


def ensure_admin_user(
    db_path: str | Path,
    username: str,
    password: str,
    display_name: str = "管理员",
) -> dict[str, Any]:
    """Create or update an admin user in SQLite. Rejects empty username/password."""
    clean_username = (username or "").strip()
    if not clean_username or len(clean_username) < 2 or len(clean_username) > 32:
        raise ValueError("Admin username must be 2..32 characters")
    if not password or len(password) < 6:
        raise ValueError("Admin password must be at least 6 characters")
    if len(password.encode("utf-8")) > 72:
        raise ValueError("Admin password must be at most 72 bytes")
    clean_display = (display_name or clean_username).strip() or clean_username

    init_db(db_path)
    conn = get_connection(db_path)
    try:
        now = utc_now_iso()
        pw_hash = hash_password(password)
        existing = conn.execute(
            'SELECT * FROM "user" WHERE username = ?', (clean_username,)
        ).fetchone()
        if existing is not None:
            conn.execute(
                """
                UPDATE "user"
                SET display_name = ?, password_hash = ?, role = 'admin',
                    is_active = 1, updated_at = ?
                WHERE id = ?
                """,
                (clean_display, pw_hash, now, existing["id"]),
            )
            user_id = existing["id"]
        else:
            user_id = f"usr_{uuid.uuid4().hex[:16]}"
            conn.execute(
                """
                INSERT INTO "user" (
                    id, display_name, created_at, updated_at,
                    username, password_hash, role, is_active
                ) VALUES (?, ?, ?, ?, ?, ?, 'admin', 1)
                """,
                (user_id, clean_display, now, now, clean_username, pw_hash),
            )
            ensure_user_setting(conn, user_id)
        conn.commit()
        row = conn.execute('SELECT * FROM "user" WHERE id = ?', (user_id,)).fetchone()
        assert row is not None
        return serialize_user(row)
    finally:
        conn.close()


def serialize_user(row: sqlite3.Row) -> dict[str, Any]:
    """Serialize a user row to camelCase JSON (never exposing password_hash)."""
    return {
        "id": row["id"],
        "username": row["username"],
        "displayName": row["display_name"],
        "role": row["role"],
        "isActive": bool(row["is_active"]),
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
    }


def get_user_demo_state(conn: sqlite3.Connection, user_id: str) -> str:
    """Return persisted demo initialization state: 'uninitialized' | 'seeded' | 'cleared'."""
    row = conn.execute(
        "SELECT demo_data_state FROM user_demo_state WHERE user_id = ?",
        (user_id,),
    ).fetchone()
    if row is None:
        return "uninitialized"
    return str(row["demo_data_state"])


def set_user_demo_state(conn: sqlite3.Connection, user_id: str, state: str) -> None:
    """Persist per-user demo initialization state in SQLite."""
    if state not in ("uninitialized", "seeded", "cleared"):
        raise ValueError(f"Invalid demo_data_state: {state}")
    now = utc_now_iso()
    conn.execute(
        """
        INSERT INTO user_demo_state (user_id, demo_data_state, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
            demo_data_state = excluded.demo_data_state,
            updated_at = excluded.updated_at
        """,
        (user_id, state, now),
    )


def _demo_record_id(user_id: str, canonical_id: str) -> str:
    """Use exact mockData IDs for demo-user; namespace cleanly for other users."""
    if user_id == DEMO_USER_ID:
        return canonical_id
    prefix = f"{user_id[:24]}__"
    return f"{prefix}{canonical_id}"[:64]


def reseed_demo_data_for_user(conn: sqlite3.Connection, user_id: str) -> None:
    """Delete and reseed exact 10 sessions / 11 reminders / 6 activities for source='demo'."""
    now_utc = datetime.now(timezone.utc)
    now_sh = now_utc.astimezone(SHANGHAI_TZ)
    today_start_sh = now_sh.replace(hour=0, minute=0, second=0, microsecond=0)

    def sh_dt(offset_days: int, hour: int, minute: int, second: int = 0) -> datetime:
        base = today_start_sh + timedelta(days=offset_days)
        return base.replace(hour=hour, minute=minute, second=second).astimezone(
            timezone.utc
        )

    def today_before(minutes: int, fallback_minute: int) -> datetime:
        candidate = now_sh - timedelta(minutes=minutes)
        if candidate < today_start_sh + timedelta(minutes=1):
            candidate = today_start_sh + timedelta(minutes=fallback_minute)
        return candidate.astimezone(timezone.utc)

    # Clear existing demo data for this user ONLY
    conn.execute(
        "DELETE FROM activity_record WHERE user_id = ? AND source = 'demo'", (user_id,)
    )
    conn.execute(
        "DELETE FROM reminder_log WHERE user_id = ? AND source = 'demo'", (user_id,)
    )
    conn.execute(
        "DELETE FROM study_session WHERE user_id = ? AND source = 'demo'", (user_id,)
    )
    conn.execute(
        "DELETE FROM user_feedback WHERE user_id = ? AND source = 'demo'", (user_id,)
    )

    # Ensure built-in exercises exist (in case any were deleted by admin, re-seed missing built-ins)
    for ex in DEFAULT_EXERCISES:
        conn.execute(
            """
            INSERT OR IGNORE INTO exercise_item (
                id, title, category, duration_seconds, demo_duration_seconds,
                scene_tip, steps_json, benefit, is_built_in
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ex["id"],
                ex["title"],
                ex["category"],
                ex["duration_seconds"],
                ex["demo_duration_seconds"],
                ex["scene_tip"],
                json.dumps(ex["steps"], ensure_ascii=False),
                ex["benefit"],
                ex["is_built_in"],
            ),
        )

    # Reset demo settings (preserve normal focus/snooze for non-demo-user accounts sharing one setting row)
    now_str = utc_now_iso()
    existing_setting = conn.execute(
        "SELECT * FROM user_setting WHERE user_id = ?", (user_id,)
    ).fetchone()
    if existing_setting is None:
        conn.execute(
            """
            INSERT INTO user_setting (
                user_id, normal_focus_minutes, normal_snooze_minutes,
                demo_focus_seconds, demo_snooze_seconds,
                reminder_enabled, sound_enabled, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                DEFAULT_SETTING_VALUES["normal_focus_minutes"],
                DEFAULT_SETTING_VALUES["normal_snooze_minutes"],
                DEFAULT_SETTING_VALUES["demo_focus_seconds"],
                DEFAULT_SETTING_VALUES["demo_snooze_seconds"],
                DEFAULT_SETTING_VALUES["reminder_enabled"],
                DEFAULT_SETTING_VALUES["sound_enabled"],
                now_str,
            ),
        )
    elif user_id == DEMO_USER_ID:
        conn.execute(
            """
            UPDATE user_setting
            SET normal_focus_minutes = ?, normal_snooze_minutes = ?,
                demo_focus_seconds = ?, demo_snooze_seconds = ?,
                reminder_enabled = ?, sound_enabled = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                DEFAULT_SETTING_VALUES["normal_focus_minutes"],
                DEFAULT_SETTING_VALUES["normal_snooze_minutes"],
                DEFAULT_SETTING_VALUES["demo_focus_seconds"],
                DEFAULT_SETTING_VALUES["demo_snooze_seconds"],
                DEFAULT_SETTING_VALUES["reminder_enabled"],
                DEFAULT_SETTING_VALUES["sound_enabled"],
                now_str,
                user_id,
            ),
        )
    else:
        # Regular accounts share one user_setting row across demo & normal:
        # demo/reseed resets ONLY demo-exclusive timing fields while preserving
        # normal_focus_minutes, normal_snooze_minutes, reminder_enabled, and sound_enabled.
        conn.execute(
            """
            UPDATE user_setting
            SET demo_focus_seconds = ?, demo_snooze_seconds = ?, updated_at = ?
            WHERE user_id = ?
            """,
            (
                DEFAULT_SETTING_VALUES["demo_focus_seconds"],
                DEFAULT_SETTING_VALUES["demo_snooze_seconds"],
                now_str,
                user_id,
            ),
        )

    end_d6 = sh_dt(-6, 9, 55, 0)
    end_d5 = sh_dt(-5, 15, 0, 0)
    end_d4 = sh_dt(-4, 19, 30, 0)
    end_d3 = sh_dt(-3, 15, 50, 0)
    end_d2 = sh_dt(-2, 20, 40, 0)
    end_d1_s6 = sh_dt(-1, 11, 0, 0)
    end_d1_s7 = sh_dt(-1, 16, 30, 0)
    end_today_s8 = today_before(10, 2)
    end_today_s9 = today_before(3, 4)
    end_today_s10 = today_before(30, 1)

    def sid(name: str) -> str:
        return _demo_record_id(user_id, name)

    sessions = [
        (sid("sess_demo_01"), "completed", 2700, 2700, end_d6 - timedelta(seconds=2700), end_d6),
        (sid("sess_demo_02"), "completed", 3600, 3600, end_d5 - timedelta(seconds=3600), end_d5),
        (sid("sess_demo_03"), "completed", 1800, 1800, end_d4 - timedelta(seconds=1800), end_d4),
        (sid("sess_demo_04"), "completed", 3000, 3000, end_d3 - timedelta(seconds=3000), end_d3),
        (sid("sess_demo_05"), "completed", 2400, 2400, end_d2 - timedelta(seconds=2400), end_d2),
        (sid("sess_demo_06"), "completed", 3600, 3600, end_d1_s6 - timedelta(seconds=3600), end_d1_s6),
        (sid("sess_demo_07"), "completed", 1800, 1800, end_d1_s7 - timedelta(seconds=1800), end_d1_s7),
        (sid("sess_demo_08"), "completed", 2700, 2700, end_today_s8 - timedelta(seconds=2700), end_today_s8),
        (sid("sess_demo_09"), "completed", 1200, 1200, end_today_s9 - timedelta(seconds=1200), end_today_s9),
        (sid("sess_demo_10"), "ended", 1800, 600, end_today_s10 - timedelta(seconds=600), end_today_s10),
    ]

    for s_id, status, planned, elapsed, started_dt, ended_dt in sessions:
        started_iso = format_utc_iso(started_dt)
        ended_iso = format_utc_iso(ended_dt)
        conn.execute(
            """
            INSERT INTO study_session (
                id, user_id, source, status, planned_focus_seconds,
                elapsed_focus_seconds, started_at, ended_at, created_at, updated_at
            ) VALUES (?, ?, 'demo', ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                s_id,
                user_id,
                status,
                planned,
                elapsed,
                started_iso,
                ended_iso,
                started_iso,
                ended_iso,
            ),
        )

    reminders = [
        (sid("rem_demo_01"), sid("sess_demo_01"), 1, 1, "accept", end_d6 + timedelta(seconds=10), end_d6 + timedelta(seconds=15)),
        (sid("rem_demo_02"), sid("sess_demo_02"), 1, 1, "skip", end_d5 + timedelta(seconds=10), end_d5 + timedelta(seconds=14)),
        (sid("rem_demo_03"), sid("sess_demo_03"), 1, 1, "snooze", end_d4 + timedelta(seconds=10), end_d4 + timedelta(seconds=15)),
        (sid("rem_demo_04"), sid("sess_demo_03"), 1, 2, "accept", end_d4 + timedelta(seconds=20), end_d4 + timedelta(seconds=25)),
        (sid("rem_demo_05"), sid("sess_demo_04"), 1, 1, "skip", end_d3 + timedelta(seconds=10), end_d3 + timedelta(seconds=14)),
        (sid("rem_demo_06"), sid("sess_demo_05"), 1, 1, "accept", end_d2 + timedelta(seconds=10), end_d2 + timedelta(seconds=15)),
        (sid("rem_demo_07"), sid("sess_demo_06"), 1, 1, "accept", end_d1_s6 + timedelta(seconds=10), end_d1_s6 + timedelta(seconds=15)),
        (sid("rem_demo_08"), sid("sess_demo_07"), 1, 1, "accept", end_d1_s7 + timedelta(seconds=10), end_d1_s7 + timedelta(seconds=15)),
        (sid("rem_demo_09"), sid("sess_demo_08"), 1, 1, "snooze", end_today_s8 + timedelta(seconds=10), end_today_s8 + timedelta(seconds=15)),
        (sid("rem_demo_10"), sid("sess_demo_08"), 1, 2, "accept", end_today_s8 + timedelta(seconds=20), end_today_s8 + timedelta(seconds=25)),
        (sid("rem_demo_11"), sid("sess_demo_09"), 1, 1, "skip", end_today_s9 + timedelta(seconds=10), end_today_s9 + timedelta(seconds=14)),
    ]

    for r_id, s_id, round_no, attempt_no, action, trig_dt, resp_dt in reminders:
        trig_iso = format_utc_iso(trig_dt)
        resp_iso = format_utc_iso(resp_dt)
        conn.execute(
            """
            INSERT INTO reminder_log (
                id, user_id, session_id, source, round_no, attempt_no,
                action, triggered_at, responded_at, created_at
            ) VALUES (?, ?, ?, 'demo', ?, ?, ?, ?, ?, ?)
            """,
            (
                r_id,
                user_id,
                s_id,
                round_no,
                attempt_no,
                action,
                trig_iso,
                resp_iso,
                resp_iso,
            ),
        )

    ex_map = {ex["id"]: ex for ex in DEFAULT_EXERCISES}
    activities = [
        (sid("act_demo_01"), sid("sess_demo_01"), sid("rem_demo_01"), "ex_cervical_relax", end_d6 + timedelta(seconds=15)),
        (sid("act_demo_02"), sid("sess_demo_03"), sid("rem_demo_04"), "ex_eye_20_20_20", end_d4 + timedelta(seconds=25)),
        (sid("act_demo_03"), sid("sess_demo_05"), sid("rem_demo_06"), "ex_shoulder_stretch", end_d2 + timedelta(seconds=15)),
        (sid("act_demo_04"), sid("sess_demo_06"), sid("rem_demo_07"), "ex_wrist_flex", end_d1_s6 + timedelta(seconds=15)),
        (sid("act_demo_05"), sid("sess_demo_07"), sid("rem_demo_08"), "ex_ankle_pump", end_d1_s7 + timedelta(seconds=15)),
        (sid("act_demo_06"), sid("sess_demo_08"), sid("rem_demo_10"), "ex_breathing_444", end_today_s8 + timedelta(seconds=25)),
    ]

    for a_id, s_id, r_id, ex_id, started_dt in activities:
        ex = ex_map[ex_id]
        dur = ex["duration_seconds"]
        completed_dt = started_dt + timedelta(seconds=dur)
        started_iso = format_utc_iso(started_dt)
        completed_iso = format_utc_iso(completed_dt)
        conn.execute(
            """
            INSERT INTO activity_record (
                id, user_id, source, session_id, reminder_id,
                exercise_id, exercise_title, started_at, completed_at,
                duration_seconds, created_at, updated_at
            ) VALUES (?, ?, 'demo', ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                a_id,
                user_id,
                s_id,
                r_id,
                ex["id"],
                ex["title"],
                started_iso,
                completed_iso,
                dur,
                completed_iso,
                completed_iso,
            ),
        )

    set_user_demo_state(conn, user_id, "seeded")
