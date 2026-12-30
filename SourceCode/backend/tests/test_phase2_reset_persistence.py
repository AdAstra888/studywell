"""第二阶段：示例/正常数据重置隔离、校验与重启后的 SQLite 持久化。"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

import pytest

from phase2_support import (
    assert_same_instant,
    assert_status,
    extract_list,
    login_account,
    login_admin,
    new_client,
    register_student,
    resp_json,
)

BUILTIN_EXERCISE_IDS = {
    "ex_cervical_relax",
    "ex_eye_20_20_20",
    "ex_shoulder_stretch",
    "ex_wrist_flex",
    "ex_ankle_pump",
    "ex_breathing_444",
}


def _assert_reset_ok(resp, source: str, action: str) -> None:
    assert_status(resp, 200)
    data = resp_json(resp)
    assert isinstance(data, dict)
    assert data.get("ok") is True
    assert data.get("source") == source
    assert data.get("action") == action


def _setting_payload(**overrides):
    payload = {
        "normalFocusMinutes": 25,
        "normalSnoozeMinutes": 3,
        "demoFocusSeconds": 8,
        "demoSnoozeSeconds": 4,
        "reminderEnabled": False,
        "soundEnabled": False,
    }
    payload.update(overrides)
    return payload


def _create_running_session(
    client,
    token: str | None,
    *,
    session_id: str,
    user_id: str,
    source: str,
    planned_focus_seconds: int,
):
    return client.post(
        "/api/v1/sessions",
        token=token,
        json={
            "id": session_id,
            "userId": user_id,
            "source": source,
            "status": "running",
            "plannedFocusSeconds": planned_focus_seconds,
            "elapsedFocusSeconds": 0,
            "startedAt": "2026-12-17T04:00:00.000Z",
        },
    )


def _get_list(client, path: str, token: str | None, **params):
    resp = client.get(path, token=token, params=params)
    assert_status(resp, 200)
    data = resp_json(resp)
    assert isinstance(data, list), f"{path} 应返回数组: {data!r}"
    return data


def test_reset_demo_and_normal_isolation_and_validation(phase2_server):
    server = phase2_server
    student_a = register_student(server)
    student_b = register_student(server)

    # ---------- 游客 demo-user：重置示例与正常数据隔离 ----------
    with new_client(server) as guest:
        guest_session_id = f"sess_guest_{secrets.token_hex(4)}"
        created = _create_running_session(
            guest,
            None,
            session_id=guest_session_id,
            user_id="demo-user",
            source="demo",
            planned_focus_seconds=10,
        )
        assert_status(created, 201)

        custom_demo_user_setting = _setting_payload(
            normalFocusMinutes=30,
            normalSnoozeMinutes=4,
            demoFocusSeconds=9,
            demoSnoozeSeconds=6,
        )
        put_demo_setting = guest.put(
            "/api/v1/users/demo-user/setting",
            json=custom_demo_user_setting,
        )
        assert_status(put_demo_setting, 200)

        clear_demo_user = guest.post(
            "/api/v1/users/demo-user/data/reset",
            json={"source": "demo", "action": "clear"},
        )
        _assert_reset_ok(clear_demo_user, "demo", "clear")
        assert (
            _get_list(
                guest,
                "/api/v1/sessions",
                None,
                userId="demo-user",
                source="demo",
            )
            == []
        )
        demo_setting_after_clear = resp_json(
            guest.get("/api/v1/users/demo-user/setting")
        )
        for key, value in custom_demo_user_setting.items():
            assert demo_setting_after_clear[key] == value, "demo/clear 应保持当前设置"

        # 正常用户数据在演示示例被清空/重置前后保持不变。
        normal_user_session = f"sess_normal_{secrets.token_hex(4)}"
        created_normal = _create_running_session(
            guest,
            None,
            session_id=normal_user_session,
            user_id="normal-user",
            source="normal",
            planned_focus_seconds=300,
        )
        assert_status(created_normal, 201)

        reseed_demo_user = guest.post(
            "/api/v1/users/demo-user/data/reset",
            json={"source": "demo", "action": "reseed"},
        )
        _assert_reset_ok(reseed_demo_user, "demo", "reseed")

        demo_sessions = _get_list(
            guest,
            "/api/v1/sessions",
            None,
            userId="demo-user",
            source="demo",
        )
        demo_reminders = _get_list(
            guest,
            "/api/v1/reminders",
            None,
            userId="demo-user",
            source="demo",
        )
        demo_activities = _get_list(
            guest,
            "/api/v1/activities",
            None,
            userId="demo-user",
            source="demo",
        )
        assert len(demo_sessions) == 10, "demo/reseed 应恢复 10 条示例专注会话"
        assert len(demo_reminders) == 11, "demo/reseed 应恢复 11 条示例提醒日志"
        assert len(demo_activities) == 6, "demo/reseed 应恢复 6 条示例活动记录"

        demo_setting_resp = guest.get("/api/v1/users/demo-user/setting")
        assert_status(demo_setting_resp, 200)
        demo_setting = resp_json(demo_setting_resp)
        assert demo_setting["normalFocusMinutes"] == 45
        assert demo_setting["normalSnoozeMinutes"] == 5
        assert demo_setting["demoFocusSeconds"] == 10
        assert demo_setting["demoSnoozeSeconds"] == 5
        assert demo_setting["reminderEnabled"] is True
        assert demo_setting["soundEnabled"] is False

        # 示例近 7 天统计基准：completed=6、skip=3、snooze=2，达标率 6/(6+3)。
        today_utc8 = (datetime.now(timezone.utc) + timedelta(hours=8)).date()
        from_day = today_utc8 - timedelta(days=6)
        stats_resp = guest.get(
            "/api/v1/stats/daily",
            params={
                "userId": "demo-user",
                "source": "demo",
                "from": from_day.isoformat(),
                "to": today_utc8.isoformat(),
            },
        )
        assert_status(stats_resp, 200)
        stats_days = resp_json(stats_resp)
        assert len(stats_days) == 7
        assert [day["date"] for day in stats_days] == [
            (from_day + timedelta(days=offset)).isoformat()
            for offset in range(7)
        ]
        total_completed = sum(day["completedBreakCount"] for day in stats_days)
        total_skipped = sum(day["skippedBreakCount"] for day in stats_days)
        total_snoozed = sum(day["snoozedBreakCount"] for day in stats_days)
        assert total_completed == 6
        assert total_skipped == 3
        assert total_snoozed == 2
        assert total_completed / (total_completed + total_skipped) == pytest.approx(6 / 9)

        # demo-user 的演示清空/重置不影响 normal-user 正常记录。
        normal_user_sessions = _get_list(
            guest,
            "/api/v1/sessions",
            None,
            userId="normal-user",
            source="normal",
        )
        assert {item["id"] for item in normal_user_sessions} == {normal_user_session}

        clear_demo_again = guest.post(
            "/api/v1/users/demo-user/data/reset",
            json={"source": "demo", "action": "clear"},
        )
        _assert_reset_ok(clear_demo_again, "demo", "clear")
        assert (
            _get_list(
                guest,
                "/api/v1/sessions",
                None,
                userId="demo-user",
                source="demo",
            )
            == []
        )
        normal_user_sessions = _get_list(
            guest,
            "/api/v1/sessions",
            None,
            userId="normal-user",
            source="normal",
        )
        assert {item["id"] for item in normal_user_sessions} == {normal_user_session}

    # ---------- 学生 A：同用户 demo / normal 隔离、设置与非法组合 ----------
    with new_client(server) as client:
        custom_setting_1 = _setting_payload()
        assert_status(
            client.put(
                f"/api/v1/users/{student_a.id}/setting",
                token=student_a.token,
                json=custom_setting_1,
            ),
            200,
        )
        normal_session_id = f"sess_a_normal_{secrets.token_hex(4)}"
        demo_session_id = f"sess_a_demo_{secrets.token_hex(4)}"
        assert_status(
            _create_running_session(
                client,
                student_a.token,
                session_id=normal_session_id,
                user_id=student_a.id,
                source="normal",
                planned_focus_seconds=300,
            ),
            201,
        )
        assert_status(
            _create_running_session(
                client,
                student_a.token,
                session_id=demo_session_id,
                user_id=student_a.id,
                source="demo",
                planned_focus_seconds=10,
            ),
            201,
        )

        clear_a_demo = client.post(
            f"/api/v1/users/{student_a.id}/data/reset",
            token=student_a.token,
            json={"source": "demo", "action": "clear"},
        )
        _assert_reset_ok(clear_a_demo, "demo", "clear")
        assert (
            _get_list(
                client,
                "/api/v1/sessions",
                student_a.token,
                userId=student_a.id,
                source="demo",
            )
            == []
        )
        normal_sessions = _get_list(
            client,
            "/api/v1/sessions",
            student_a.token,
            userId=student_a.id,
            source="normal",
        )
        assert {item["id"] for item in normal_sessions} == {normal_session_id}
        setting_after_clear = resp_json(
            client.get(
                f"/api/v1/users/{student_a.id}/setting",
                token=student_a.token,
            )
        )
        for key, value in custom_setting_1.items():
            assert setting_after_clear[key] == value, "demo/clear 应保持当前设置"

        reseed_a_demo = client.post(
            f"/api/v1/users/{student_a.id}/data/reset",
            token=student_a.token,
            json={"source": "demo", "action": "reseed"},
        )
        _assert_reset_ok(reseed_a_demo, "demo", "reseed")
        demo_sessions_a = _get_list(
            client,
            "/api/v1/sessions",
            student_a.token,
            userId=student_a.id,
            source="demo",
        )
        assert len(demo_sessions_a) >= 1, "demo/reseed 应重建该用户的演示示例数据"
        normal_sessions = _get_list(
            client,
            "/api/v1/sessions",
            student_a.token,
            userId=student_a.id,
            source="normal",
        )
        assert {item["id"] for item in normal_sessions} == {normal_session_id}
        setting_after_reseed = resp_json(
            client.get(
                f"/api/v1/users/{student_a.id}/setting",
                token=student_a.token,
            )
        )
        # 普通学生账户的 user_setting 为单行同时保存两模式设置：
        # demo/reseed 仅恢复演示专属时长字段，保留正常模式专注/延后设置与共用偏好
        # （提醒/声音开关保持用户当前设置 false；与 docs/spec/data-and-api.md
        # §3.9、§5.4「不影响正常模式当前设置」及返工约定一致）。
        assert (
            setting_after_reseed["normalFocusMinutes"]
            == custom_setting_1["normalFocusMinutes"]
        )
        assert (
            setting_after_reseed["normalSnoozeMinutes"]
            == custom_setting_1["normalSnoozeMinutes"]
        )
        assert setting_after_reseed["demoFocusSeconds"] == 10
        assert setting_after_reseed["demoSnoozeSeconds"] == 5
        assert setting_after_reseed["reminderEnabled"] is False
        assert setting_after_reseed["soundEnabled"] is False

        custom_setting_2 = _setting_payload(
            normalFocusMinutes=30,
            normalSnoozeMinutes=4,
            demoFocusSeconds=9,
            demoSnoozeSeconds=5,
        )
        assert_status(
            client.put(
                f"/api/v1/users/{student_a.id}/setting",
                token=student_a.token,
                json=custom_setting_2,
            ),
            200,
        )
        demo_count_before_normal_clear = len(demo_sessions_a)
        clear_a_normal = client.post(
            f"/api/v1/users/{student_a.id}/data/reset",
            token=student_a.token,
            json={"source": "normal", "action": "clear"},
        )
        _assert_reset_ok(clear_a_normal, "normal", "clear")
        assert (
            _get_list(
                client,
                "/api/v1/sessions",
                student_a.token,
                userId=student_a.id,
                source="normal",
            )
            == []
        )
        demo_sessions_after_normal_clear = _get_list(
            client,
            "/api/v1/sessions",
            student_a.token,
            userId=student_a.id,
            source="demo",
        )
        assert len(demo_sessions_after_normal_clear) == demo_count_before_normal_clear
        setting_after_normal_clear = resp_json(
            client.get(
                f"/api/v1/users/{student_a.id}/setting",
                token=student_a.token,
            )
        )
        for key, value in custom_setting_2.items():
            assert setting_after_normal_clear[key] == value, "normal/clear 应保持当前设置"

        # 非法 source/action 组合返回 400 且不产生修改。
        demo_count_snapshot = len(demo_sessions_after_normal_clear)
        for invalid_payload in (
            {"source": "normal", "action": "reseed"},
            {"source": "demo", "action": "unknown"},
            {"source": "other", "action": "clear"},
        ):
            resp = client.post(
                f"/api/v1/users/{student_a.id}/data/reset",
                token=student_a.token,
                json=invalid_payload,
            )
            assert_status(resp, 400)
        assert (
            _get_list(
                client,
                "/api/v1/sessions",
                student_a.token,
                userId=student_a.id,
                source="normal",
            )
            == []
        )
        assert (
            len(
                _get_list(
                    client,
                    "/api/v1/sessions",
                    student_a.token,
                    userId=student_a.id,
                    source="demo",
                )
            )
            == demo_count_snapshot
        )
        setting_final = resp_json(
            client.get(
                f"/api/v1/users/{student_a.id}/setting",
                token=student_a.token,
            )
        )
        for key, value in custom_setting_2.items():
            assert setting_final[key] == value

        # 学生 B 不能重置学生 A 的数据。
        assert_status(
            client.post(
                f"/api/v1/users/{student_a.id}/data/reset",
                token=student_b.token,
                json={"source": "normal", "action": "clear"},
            ),
            403,
        )
        assert (
            len(
                _get_list(
                    client,
                    "/api/v1/sessions",
                    student_a.token,
                    userId=student_a.id,
                    source="demo",
                )
            )
            == demo_count_snapshot
        )

        # 重置与清空不影响内置动作库。
        exercises_resp = client.get("/api/v1/exercises")
        assert_status(exercises_resp, 200)
        exercises = resp_json(exercises_resp)
        assert {item["id"] for item in exercises} == BUILTIN_EXERCISE_IDS


def test_restart_persists_sqlite_data_and_cleared_state(phase2_server):
    server = phase2_server
    student = register_student(server)
    second_student = register_student(server)
    session_id = f"sess_{secrets.token_hex(5)}"
    reminder_id = f"rem_{secrets.token_hex(5)}"
    activity_id = f"act_{secrets.token_hex(5)}"
    custom_setting = _setting_payload()

    with new_client(server) as client:
        assert_status(
            client.put(
                f"/api/v1/users/{student.id}/setting",
                token=student.token,
                json=custom_setting,
            ),
            200,
        )
        assert_status(
            _create_running_session(
                client,
                student.token,
                session_id=session_id,
                user_id=student.id,
                source="normal",
                planned_focus_seconds=600,
            ),
            201,
        )
        completed = client.patch(
            f"/api/v1/sessions/{session_id}",
            token=student.token,
            json={
                "status": "completed",
                "elapsedFocusSeconds": 600,
                "endedAt": "2026-12-17T04:00:00.000Z",
            },
        )
        assert_status(completed, 200)
        assert_status(
            client.post(
                "/api/v1/reminders",
                token=student.token,
                json={
                    "id": reminder_id,
                    "userId": student.id,
                    "sessionId": session_id,
                    "source": "normal",
                    "roundNo": 1,
                    "attemptNo": 1,
                    "action": "accept",
                    "triggeredAt": "2026-12-17T04:00:00.000Z",
                    "respondedAt": "2026-12-17T04:00:05.000Z",
                },
            ),
            201,
        )
        assert_status(
            client.post(
                "/api/v1/activities",
                token=student.token,
                json={
                    "id": activity_id,
                    "userId": student.id,
                    "source": "normal",
                    "sessionId": session_id,
                    "reminderId": reminder_id,
                    "exerciseId": "ex_eye_20_20_20",
                    "exerciseTitle": "20-20-20 护眼",
                    "startedAt": "2026-12-17T04:05:00.000Z",
                    "completedAt": "2026-12-17T04:06:00.000Z",
                    "durationSeconds": 20,
                },
            ),
            201,
        )
        feedback_resp = client.post(
            "/api/v1/feedbacks",
            token=student.token,
            json={
                "userId": student.id,
                "source": "normal",
                "rating": 4,
                "content": "持久化验证反馈",
            },
        )
        assert_status(feedback_resp, 201)
        feedback_id = resp_json(feedback_resp)["id"]

        # 示例数据清空后，重启应保持为空而不自动回填。
        demo_session_id = f"sess_demo_{secrets.token_hex(4)}"
        assert_status(
            _create_running_session(
                client,
                student.token,
                session_id=demo_session_id,
                user_id=student.id,
                source="demo",
                planned_focus_seconds=10,
            ),
            201,
        )
        assert_status(
            client.post(
                f"/api/v1/users/{student.id}/data/reset",
                token=student.token,
                json={"source": "demo", "action": "clear"},
            ),
            200,
        )
        assert (
            _get_list(
                client,
                "/api/v1/sessions",
                student.token,
                userId=student.id,
                source="demo",
            )
            == []
        )

        stats_before_resp = client.get(
            "/api/v1/stats/daily",
            token=student.token,
            params={
                "userId": student.id,
                "source": "normal",
                "from": "2026-12-17",
                "to": "2026-12-17",
            },
        )
        assert_status(stats_before_resp, 200)
        stats_before = resp_json(stats_before_resp)
        assert len(stats_before) == 1
        assert stats_before[0] == {
            "date": "2026-12-17",
            "focusSeconds": 600,
            "focusSessionCount": 1,
            "completedBreakCount": 1,
            "skippedBreakCount": 0,
            "snoozedBreakCount": 0,
            "breakCompletionRate": 1.0,
        }
        assert server.db_path.is_file()
        assert server.db_path.stat().st_size > 0

    # 使用同一 SQLite 文件与同一 JWT 密钥重启服务。
    server.restart()
    assert server.db_path.is_file()

    with new_client(server) as client:
        # 重启后旧 Token（同一 JWT 密钥）仍有效，重新登录也可用。
        me_old_token = client.get("/api/v1/auth/me", token=student.token)
        assert_status(me_old_token, 200)
        me_data = resp_json(me_old_token)
        assert me_data["authenticated"] is True
        assert me_data["user"]["id"] == student.id

        login_payload = login_account(server, student.username, student.password)
        assert login_payload["user"]["id"] == student.id
        login_token = login_payload["token"]

        # 管理员账号与凭据在重启后保持可用。
        admin_user, admin_token = login_admin(server)
        assert admin_user.get("role") == "admin"
        users_resp = client.get("/api/v1/admin/users", token=admin_token)
        assert_status(users_resp, 200)
        users = extract_list(resp_json(users_resp), "users", "items", "data")
        assert any(u.get("id") == student.id for u in users if isinstance(u, dict))

        # 设置持久化。
        setting_after = resp_json(
            client.get(
                f"/api/v1/users/{student.id}/setting",
                token=login_token,
            )
        )
        for key, value in custom_setting.items():
            assert setting_after[key] == value

        # 会话、提醒、活动记录与反馈全部持久化且关联关系保留。
        sessions = _get_list(
            client,
            "/api/v1/sessions",
            login_token,
            userId=student.id,
            source="normal",
        )
        assert len(sessions) == 1
        session = sessions[0]
        assert session["id"] == session_id
        assert session["status"] == "completed"
        assert session["elapsedFocusSeconds"] == 600
        assert_same_instant(session["endedAt"], "2026-12-17T04:00:00.000Z")

        reminders = _get_list(
            client,
            "/api/v1/reminders",
            login_token,
            userId=student.id,
            source="normal",
        )
        assert len(reminders) == 1
        assert reminders[0]["id"] == reminder_id
        assert reminders[0]["action"] == "accept"
        assert_same_instant(reminders[0]["triggeredAt"], "2026-12-17T04:00:00.000Z")

        activities = _get_list(
            client,
            "/api/v1/activities",
            login_token,
            userId=student.id,
            source="normal",
        )
        assert len(activities) == 1
        activity = activities[0]
        assert activity["id"] == activity_id
        assert activity["sessionId"] == session_id
        assert activity["reminderId"] == reminder_id
        assert_same_instant(activity["completedAt"], "2026-12-17T04:06:00.000Z")

        feedbacks = _get_list(
            client,
            "/api/v1/feedbacks",
            login_token,
            userId=student.id,
            source="normal",
        )
        assert len(feedbacks) == 1
        assert feedbacks[0]["id"] == feedback_id
        assert feedbacks[0]["content"] == "持久化验证反馈"
        assert feedbacks[0]["rating"] == 4

        stats_after_resp = client.get(
            "/api/v1/stats/daily",
            token=login_token,
            params={
                "userId": student.id,
                "source": "normal",
                "from": "2026-12-17",
                "to": "2026-12-17",
            },
        )
        assert_status(stats_after_resp, 200)
        assert resp_json(stats_after_resp) == stats_before

        # 清空后的 demo 数据重启后仍为空，不自动回填示例数据。
        assert (
            _get_list(
                client,
                "/api/v1/sessions",
                login_token,
                userId=student.id,
                source="demo",
            )
            == []
        )

        # ---------- 重启后的越权边界：第二个学生与独立游客会话 ----------
        # 第二个学生：旧 Token（同一 JWT 密钥）与重新登录均可用，但不能读写他人记录。
        b_old_me = client.get("/api/v1/auth/me", token=second_student.token)
        assert_status(b_old_me, 200)
        b_old_data = resp_json(b_old_me)
        assert b_old_data["authenticated"] is True
        assert b_old_data["user"]["id"] == second_student.id

        b_login_payload = login_account(
            server,
            second_student.username,
            second_student.password,
        )
        assert b_login_payload["user"]["id"] == second_student.id
        b_new_token = b_login_payload["token"]

        for label, b_token in (
            ("旧Token", second_student.token),
            ("重新登录Token", b_new_token),
        ):
            assert_status(
                client.get(
                    "/api/v1/sessions",
                    token=b_token,
                    params={"userId": student.id, "source": "normal"},
                ),
                403,
                f"重启后第二个学生{label}读取他人会话应返回 403",
            )
            assert_status(
                client.get(
                    "/api/v1/stats/daily",
                    token=b_token,
                    params={"userId": student.id, "source": "normal"},
                ),
                403,
            )
            assert_status(
                client.get(
                    f"/api/v1/users/{student.id}/setting",
                    token=b_token,
                ),
                403,
            )
            assert_status(
                client.patch(
                    f"/api/v1/sessions/{session_id}",
                    token=b_token,
                    json={"status": "ended", "elapsedFocusSeconds": 1},
                ),
                403,
            )
            assert_status(
                client.delete(f"/api/v1/reminders/{reminder_id}", token=b_token),
                403,
            )
            assert_status(
                client.patch(
                    f"/api/v1/activities/{activity_id}",
                    token=b_token,
                    json={"durationSeconds": 999},
                ),
                403,
            )
            assert_status(
                client.get(
                    "/api/v1/feedbacks",
                    token=b_token,
                    params={"userId": student.id, "source": "normal"},
                ),
                403,
            )
            assert_status(
                client.post(
                    "/api/v1/sessions",
                    token=b_token,
                    json={
                        "id": f"sess_cross_{secrets.token_hex(4)}",
                        "userId": student.id,
                        "source": "normal",
                        "status": "running",
                        "plannedFocusSeconds": 60,
                        "elapsedFocusSeconds": 0,
                        "startedAt": "2026-12-17T04:00:00.000Z",
                    },
                ),
                403,
            )

        # 独立游客会话（无 Token、无 Cookie）：不能读取或写入已注册学生数据。
        with new_client(server) as guest:
            guest_me = guest.get("/api/v1/auth/me")
            assert_status(guest_me, 200)
            assert resp_json(guest_me) == {"authenticated": False, "user": None}
            assert_status(
                guest.get(
                    "/api/v1/sessions",
                    params={"userId": student.id, "source": "normal"},
                ),
                401,
            )
            assert_status(
                guest.get(
                    "/api/v1/stats/daily",
                    params={"userId": student.id, "source": "normal"},
                ),
                401,
            )
            assert_status(
                guest.get(f"/api/v1/users/{student.id}/setting"),
                401,
            )
            assert_status(
                guest.get(
                    "/api/v1/feedbacks",
                    params={"userId": student.id, "source": "normal"},
                ),
                401,
            )
            assert_status(
                guest.post(
                    "/api/v1/sessions",
                    json={
                        "id": f"sess_guest_cross_{secrets.token_hex(4)}",
                        "userId": student.id,
                        "source": "normal",
                        "status": "running",
                        "plannedFocusSeconds": 60,
                        "elapsedFocusSeconds": 0,
                        "startedAt": "2026-12-17T04:00:00.000Z",
                    },
                ),
                401,
            )
            assert_status(
                guest.patch(
                    f"/api/v1/sessions/{session_id}",
                    json={"status": "ended", "elapsedFocusSeconds": 1},
                ),
                401,
            )
            assert_status(
                guest.delete(f"/api/v1/activities/{activity_id}"),
                401,
            )

        # 越权尝试后 A 的数据仍完整。
        sessions_after_attacks = _get_list(
            client,
            "/api/v1/sessions",
            login_token,
            userId=student.id,
            source="normal",
        )
        assert [item["id"] for item in sessions_after_attacks] == [session_id]
        activities_after_attacks = _get_list(
            client,
            "/api/v1/activities",
            login_token,
            userId=student.id,
            source="normal",
        )
        assert len(activities_after_attacks) == 1
        assert activities_after_attacks[0]["id"] == activity_id


def _last_seven_days_utc8() -> tuple[str, str]:
    today = (datetime.now(timezone.utc) + timedelta(hours=8)).date()
    start = today - timedelta(days=6)
    return start.isoformat(), today.isoformat()


def _stats_days_for_range(client, token, user_id: str, source: str, from_day: str, to_day: str):
    resp = client.get(
        "/api/v1/stats/daily",
        token=token,
        params={
            "userId": user_id,
            "source": source,
            "from": from_day,
            "to": to_day,
        },
    )
    assert_status(resp, 200)
    days = resp_json(resp)
    assert isinstance(days, list)
    return days


def _assert_demo_state_empty(client, token, user_id: str) -> None:
    assert _get_list(client, "/api/v1/sessions", token, userId=user_id, source="demo") == []
    assert _get_list(client, "/api/v1/reminders", token, userId=user_id, source="demo") == []
    assert _get_list(client, "/api/v1/activities", token, userId=user_id, source="demo") == []
    from_day, to_day = _last_seven_days_utc8()
    days = _stats_days_for_range(client, token, user_id, "demo", from_day, to_day)
    assert len(days) == 7
    expected_dates = [
        (datetime.fromisoformat(to_day).date() - timedelta(days=6 - offset)).isoformat()
        for offset in range(7)
    ]
    assert [day["date"] for day in days] == expected_dates
    for day in days:
        assert day["focusSeconds"] == 0
        assert day["focusSessionCount"] == 0
        assert day["completedBreakCount"] == 0
        assert day["skippedBreakCount"] == 0
        assert day["snoozedBreakCount"] == 0
        assert day["breakCompletionRate"] is None


def test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences(phase2_server):
    """返工回归：普通学生非默认关闭提醒/声音时，demo 清空与重置保留 normal 及共用偏好。"""
    server = phase2_server
    student = register_student(server)
    normal_session_id = f"sess_normal_{secrets.token_hex(4)}"
    demo_session_id = f"sess_demo_{secrets.token_hex(4)}"
    configured_setting = {
        "normalFocusMinutes": 25,
        "normalSnoozeMinutes": 3,
        "demoFocusSeconds": 15,
        "demoSnoozeSeconds": 3,
        "reminderEnabled": False,
        "soundEnabled": False,
    }

    with new_client(server) as client:
        assert_status(
            client.put(
                f"/api/v1/users/{student.id}/setting",
                token=student.token,
                json=configured_setting,
            ),
            200,
        )
        initial_setting = resp_json(
            client.get(f"/api/v1/users/{student.id}/setting", token=student.token)
        )
        for key, value in configured_setting.items():
            assert initial_setting[key] == value
        assert initial_setting["normalFocusMinutes"] == 25
        assert initial_setting["normalSnoozeMinutes"] == 3
        assert initial_setting["demoFocusSeconds"] == 15
        assert initial_setting["demoSnoozeSeconds"] == 3
        assert initial_setting["reminderEnabled"] is False
        assert initial_setting["soundEnabled"] is False

        assert_status(
            _create_running_session(
                client,
                student.token,
                session_id=normal_session_id,
                user_id=student.id,
                source="normal",
                planned_focus_seconds=300,
            ),
            201,
        )
        assert_status(
            _create_running_session(
                client,
                student.token,
                session_id=demo_session_id,
                user_id=student.id,
                source="demo",
                planned_focus_seconds=15,
            ),
            201,
        )

        # 非默认关闭状态下执行 demo+clear：仅清空 demo 数据，设置全部保持当前值。
        clear_resp = client.post(
            f"/api/v1/users/{student.id}/data/reset",
            token=student.token,
            json={"source": "demo", "action": "clear"},
        )
        _assert_reset_ok(clear_resp, "demo", "clear")
        assert _get_list(
            client, "/api/v1/sessions", student.token,
            userId=student.id, source="demo",
        ) == []
        normal_sessions = _get_list(
            client, "/api/v1/sessions", student.token,
            userId=student.id, source="normal",
        )
        assert {item["id"] for item in normal_sessions} == {normal_session_id}
        setting_after_clear = resp_json(
            client.get(f"/api/v1/users/{student.id}/setting", token=student.token)
        )
        for key, value in configured_setting.items():
            assert setting_after_clear[key] == value, f"demo/clear 应保持当前设置字段 {key}"
        assert setting_after_clear["reminderEnabled"] is False
        assert setting_after_clear["soundEnabled"] is False

        # 非默认关闭状态下执行 demo+reseed：
        # - 仅 demo 专属时长恢复默认（10/5）；
        # - normal 25/3 保留；
        # - 共用偏好 reminderEnabled=false、soundEnabled=false 必须保持 false。
        reseed_resp = client.post(
            f"/api/v1/users/{student.id}/data/reset",
            token=student.token,
            json={"source": "demo", "action": "reseed"},
        )
        _assert_reset_ok(reseed_resp, "demo", "reseed")
        demo_sessions = _get_list(
            client, "/api/v1/sessions", student.token,
            userId=student.id, source="demo",
        )
        demo_reminders = _get_list(
            client, "/api/v1/reminders", student.token,
            userId=student.id, source="demo",
        )
        demo_activities = _get_list(
            client, "/api/v1/activities", student.token,
            userId=student.id, source="demo",
        )
        assert len(demo_sessions) == 10
        assert len(demo_reminders) == 11
        assert len(demo_activities) == 6
        normal_sessions = _get_list(
            client, "/api/v1/sessions", student.token,
            userId=student.id, source="normal",
        )
        assert {item["id"] for item in normal_sessions} == {normal_session_id}
        setting_after_reseed = resp_json(
            client.get(f"/api/v1/users/{student.id}/setting", token=student.token)
        )
        assert setting_after_reseed["normalFocusMinutes"] == 25
        assert setting_after_reseed["normalSnoozeMinutes"] == 3
        assert setting_after_reseed["demoFocusSeconds"] == 10
        assert setting_after_reseed["demoSnoozeSeconds"] == 5
        assert setting_after_reseed["reminderEnabled"] is False
        assert setting_after_reseed["soundEnabled"] is False

    # 重启同一临时 SQLite（同 JWT 密钥）后全新客户端重新登录，设置仍持久化为 25/3/10/5/false/false。
    server.restart()
    with new_client(server) as fresh_client:
        login_resp = fresh_client.post(
            "/api/v1/auth/login",
            json={"username": student.username, "password": student.password},
        )
        assert_status(login_resp, 200)
        login_data = resp_json(login_resp)
        token = login_data["token"]
        setting_after_restart = resp_json(
            fresh_client.get(
                f"/api/v1/users/{student.id}/setting",
                token=token,
            )
        )
        assert setting_after_restart["normalFocusMinutes"] == 25
        assert setting_after_restart["normalSnoozeMinutes"] == 3
        assert setting_after_restart["demoFocusSeconds"] == 10
        assert setting_after_restart["demoSnoozeSeconds"] == 5
        assert setting_after_restart["reminderEnabled"] is False
        assert setting_after_restart["soundEnabled"] is False
        # 重启后 normal 会话仍保留。
        normal_sessions = _get_list(
            fresh_client, "/api/v1/sessions", token,
            userId=student.id, source="normal",
        )
        assert {item["id"] for item in normal_sessions} == {normal_session_id}


def test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed(phase2_server):
    """返工回归：学生清空演示后重启并用全新客户端重新登录，空态不复活；仅显式 reseed 可恢复。"""
    server = phase2_server
    student = register_student(server)
    never_initialized = register_student(server)

    # 从未初始化的新学生：登录与查询均不会自动播种示例数据。
    with new_client(server) as fresh_never:
        login_resp = fresh_never.post(
            "/api/v1/auth/login",
            json={
                "username": never_initialized.username,
                "password": never_initialized.password,
            },
        )
        assert_status(login_resp, 200)
        fresh_never_token = resp_json(login_resp)["token"]
        _assert_demo_state_empty(fresh_never, fresh_never_token, never_initialized.id)

    # 学生 A 先显式恢复示例数据，再主动清空演示数据。
    with new_client(server) as client:
        reseed_first = client.post(
            f"/api/v1/users/{student.id}/data/reset",
            token=student.token,
            json={"source": "demo", "action": "reseed"},
        )
        _assert_reset_ok(reseed_first, "demo", "reseed")
        assert len(
            _get_list(
                client, "/api/v1/sessions", student.token,
                userId=student.id, source="demo",
            )
        ) == 10
        clear_resp = client.post(
            f"/api/v1/users/{student.id}/data/reset",
            token=student.token,
            json={"source": "demo", "action": "clear"},
        )
        _assert_reset_ok(clear_resp, "demo", "clear")
        _assert_demo_state_empty(client, student.token, student.id)

    # 同一临时 SQLite 文件与同一 JWT 密钥重启，模拟新浏览器（全新 HTTP 客户端，无旧 Cookie/Token）。
    server.restart()
    with new_client(server) as fresh_browser:
        login_resp = fresh_browser.post(
            "/api/v1/auth/login",
            json={"username": student.username, "password": student.password},
        )
        assert_status(login_resp, 200)
        login_data = resp_json(login_resp)
        fresh_token = login_data["token"]
        assert fresh_browser.cookies.get("studywell_token")
        # 登录过程不会自动触发 data/reset 或示例播种：演示数据仍为空、统计为空态。
        _assert_demo_state_empty(fresh_browser, fresh_token, student.id)

    # 第二个独立全新客户端再次登录，验证跨会话继续为空，不会在首次访问时复活示例数据。
    with new_client(server) as second_browser:
        login_resp = second_browser.post(
            "/api/v1/auth/login",
            json={"username": student.username, "password": student.password},
        )
        assert_status(login_resp, 200)
        second_token = resp_json(login_resp)["token"]
        assert second_browser.cookies.get("studywell_token")
        _assert_demo_state_empty(second_browser, second_token, student.id)
        # 从未初始化学生跨重启/跨会话也保持空态：登录均不自动播种示例数据，
        # 只有显式 data/reset 才播种；主动清空的 A 同样保持空态直到显式重置。
        never_login = second_browser.post(
            "/api/v1/auth/login",
            json={
                "username": never_initialized.username,
                "password": never_initialized.password,
            },
        )
        assert_status(never_login, 200)
        never_token = resp_json(never_login)["token"]
        _assert_demo_state_empty(second_browser, never_token, never_initialized.id)

        # 只有显式调用 data/reset(demo+reseed) 才恢复 10 会话 / 11 提醒 / 6 活动与 66.7% 整体达标率。
        explicit_reseed = second_browser.post(
            f"/api/v1/users/{student.id}/data/reset",
            token=second_token,
            json={"source": "demo", "action": "reseed"},
        )
        _assert_reset_ok(explicit_reseed, "demo", "reseed")
        assert len(
            _get_list(
                second_browser, "/api/v1/sessions", second_token,
                userId=student.id, source="demo",
            )
        ) == 10
        assert len(
            _get_list(
                second_browser, "/api/v1/reminders", second_token,
                userId=student.id, source="demo",
            )
        ) == 11
        assert len(
            _get_list(
                second_browser, "/api/v1/activities", second_token,
                userId=student.id, source="demo",
            )
        ) == 6
        from_day, to_day = _last_seven_days_utc8()
        stats_days = _stats_days_for_range(
            second_browser, second_token, student.id, "demo", from_day, to_day
        )
        assert len(stats_days) == 7
        total_completed = sum(day["completedBreakCount"] for day in stats_days)
        total_skipped = sum(day["skippedBreakCount"] for day in stats_days)
        total_snoozed = sum(day["snoozedBreakCount"] for day in stats_days)
        assert total_completed == 6
        assert total_skipped == 3
        assert total_snoozed == 2
        overall_rate = total_completed / (total_completed + total_skipped)
        assert overall_rate == pytest.approx(6 / 9)
        assert overall_rate == pytest.approx(0.667, abs=1e-3)
