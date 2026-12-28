"""第二阶段：用户设置、专注计时、提醒流程、统计口径与重复提交幂等。"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone

from phase2_support import (
    assert_same_instant,
    assert_status,
    new_client,
    register_student,
    resp_json,
)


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


def test_user_setting_defaults_update_and_validation(phase2_server):
    server = phase2_server
    student = register_student(server)

    with new_client(server) as client:
        setting_resp = client.get(
            f"/api/v1/users/{student.id}/setting",
            token=student.token,
        )
        assert_status(setting_resp, 200)
        setting = resp_json(setting_resp)
        assert setting["userId"] == student.id
        assert setting["normalFocusMinutes"] == 45
        assert setting["normalSnoozeMinutes"] == 5
        assert setting["demoFocusSeconds"] == 10
        assert setting["demoSnoozeSeconds"] == 5
        assert setting["reminderEnabled"] is True
        assert setting["soundEnabled"] is False
        assert isinstance(setting.get("updatedAt"), str) and setting["updatedAt"]

        valid_payload = _setting_payload()
        update_resp = client.put(
            f"/api/v1/users/{student.id}/setting",
            token=student.token,
            json=valid_payload,
        )
        assert_status(update_resp, 200)
        updated = resp_json(update_resp)
        for key, value in valid_payload.items():
            assert updated[key] == value, f"设置字段 {key} 未按请求更新"
        assert isinstance(updated.get("updatedAt"), str) and updated["updatedAt"]

        confirm = resp_json(
            client.get(f"/api/v1/users/{student.id}/setting", token=student.token)
        )
        for key, value in valid_payload.items():
            assert confirm[key] == value

        invalid_payloads = [
            _setting_payload(normalFocusMinutes=0),
            _setting_payload(normalFocusMinutes=181),
            _setting_payload(normalSnoozeMinutes=0),
            _setting_payload(normalSnoozeMinutes=61),
            _setting_payload(demoFocusSeconds=0),
            _setting_payload(demoFocusSeconds=601),
            _setting_payload(demoSnoozeSeconds=0),
            _setting_payload(demoSnoozeSeconds=301),
            {
                key: value
                for key, value in valid_payload.items()
                if key != "soundEnabled"
            },
        ]
        for payload in invalid_payloads:
            resp = client.put(
                f"/api/v1/users/{student.id}/setting",
                token=student.token,
                json=payload,
            )
            assert_status(resp, 400)

        after_invalid = resp_json(
            client.get(f"/api/v1/users/{student.id}/setting", token=student.token)
        )
        for key, value in valid_payload.items():
            assert after_invalid[key] == value, "非法设置请求不应修改已保存设置"

        # 游客可读取演示用户默认设置。
        with new_client(server) as guest:
            guest_setting = guest.get("/api/v1/users/demo-user/setting")
            assert_status(guest_setting, 200)
            guest_data = resp_json(guest_setting)
            assert guest_data["userId"] == "demo-user"
            assert guest_data["normalFocusMinutes"] == 45
            assert guest_data["demoFocusSeconds"] == 10


def test_focus_reminder_activity_flow_and_daily_stats(phase2_server):
    server = phase2_server
    student = register_student(server)
    session_1 = f"sess_{secrets.token_hex(5)}"
    session_2 = f"sess_{secrets.token_hex(5)}"
    reminder_accept = f"rem_{secrets.token_hex(5)}"
    reminder_snooze = f"rem_{secrets.token_hex(5)}"
    reminder_skip = f"rem_{secrets.token_hex(5)}"
    activity_1 = f"act_{secrets.token_hex(5)}"

    with new_client(server) as client:
        # 创建专注会话并验证状态流转与非法流转 409。
        create_s1 = client.post(
            "/api/v1/sessions",
            token=student.token,
            json={
                "id": session_1,
                "userId": student.id,
                "source": "normal",
                "status": "running",
                "plannedFocusSeconds": 600,
                "elapsedFocusSeconds": 0,
                "startedAt": "2026-12-17T12:00:00.000Z",
            },
        )
        assert_status(create_s1, 201)
        s1 = resp_json(create_s1)
        assert s1["id"] == session_1
        assert s1["userId"] == student.id
        assert s1["source"] == "normal"
        assert s1["status"] == "running"
        assert s1["plannedFocusSeconds"] == 600
        assert s1["elapsedFocusSeconds"] == 0
        assert_same_instant(s1["startedAt"], "2026-12-17T12:00:00.000Z")

        paused = client.patch(
            f"/api/v1/sessions/{session_1}",
            token=student.token,
            json={"status": "paused", "elapsedFocusSeconds": 30},
        )
        assert_status(paused, 200)
        paused_data = resp_json(paused)
        assert paused_data["status"] == "paused"
        assert paused_data["elapsedFocusSeconds"] == 30

        resumed = client.patch(
            f"/api/v1/sessions/{session_1}",
            token=student.token,
            json={"status": "running"},
        )
        assert_status(resumed, 200)
        assert resp_json(resumed)["status"] == "running"

        completed = client.patch(
            f"/api/v1/sessions/{session_1}",
            token=student.token,
            json={
                "status": "completed",
                "elapsedFocusSeconds": 600,
                "endedAt": "2026-12-17T12:10:00.000Z",
            },
        )
        assert_status(completed, 200)
        completed_data = resp_json(completed)
        assert completed_data["status"] == "completed"
        assert completed_data["elapsedFocusSeconds"] == 600
        assert_same_instant(completed_data["endedAt"], "2026-12-17T12:10:00.000Z")

        # 终态不可回退到运行中/暂停。
        invalid_transition = client.patch(
            f"/api/v1/sessions/{session_1}",
            token=student.token,
            json={"status": "paused", "elapsedFocusSeconds": 100},
        )
        assert_status(invalid_transition, 409)

        # 第二个会话手动结束；结束时间落在 UTC+8 的 2026-12-17（UTC 仍为 12-16）。
        create_s2 = client.post(
            "/api/v1/sessions",
            token=student.token,
            json={
                "id": session_2,
                "userId": student.id,
                "source": "normal",
                "status": "running",
                "plannedFocusSeconds": 300,
                "elapsedFocusSeconds": 0,
                "startedAt": "2026-12-16T17:00:00.000Z",
            },
        )
        assert_status(create_s2, 201)
        ended = client.patch(
            f"/api/v1/sessions/{session_2}",
            token=student.token,
            json={
                "status": "ended",
                "elapsedFocusSeconds": 120,
                "endedAt": "2026-12-16T17:30:00.000Z",
            },
        )
        assert_status(ended, 200)
        assert resp_json(ended)["status"] == "ended"
        assert_status(
            client.patch(
                f"/api/v1/sessions/{session_2}",
                token=student.token,
                json={"status": "running"},
            ),
            409,
        )

        # 提醒流程：accept → 同轮 snooze(attempt 2) → 另一轮 skip。
        accept_resp = client.post(
            "/api/v1/reminders",
            token=student.token,
            json={
                "id": reminder_accept,
                "userId": student.id,
                "sessionId": session_1,
                "source": "normal",
                "roundNo": 1,
                "attemptNo": 1,
                "action": "accept",
                "triggeredAt": "2026-12-17T12:10:05.000Z",
                "respondedAt": "2026-12-17T12:10:10.000Z",
            },
        )
        assert_status(accept_resp, 201)
        accept_data = resp_json(accept_resp)
        assert accept_data["id"] == reminder_accept
        assert accept_data["action"] == "accept"
        assert accept_data["roundNo"] == 1
        assert accept_data["attemptNo"] == 1

        snooze_resp = client.post(
            "/api/v1/reminders",
            token=student.token,
            json={
                "id": reminder_snooze,
                "userId": student.id,
                "sessionId": session_1,
                "source": "normal",
                "roundNo": 1,
                "attemptNo": 2,
                "action": "snooze",
                "triggeredAt": "2026-12-17T12:15:00.000Z",
                "respondedAt": "2026-12-17T12:15:02.000Z",
            },
        )
        assert_status(snooze_resp, 201)
        assert resp_json(snooze_resp)["action"] == "snooze"
        assert resp_json(snooze_resp)["attemptNo"] == 2

        skip_resp = client.post(
            "/api/v1/reminders",
            token=student.token,
            json={
                "id": reminder_skip,
                "userId": student.id,
                "sessionId": session_1,
                "source": "normal",
                "roundNo": 2,
                "attemptNo": 1,
                "action": "skip",
                "triggeredAt": "2026-12-17T12:16:00.000Z",
                "respondedAt": "2026-12-17T12:16:03.000Z",
            },
        )
        assert_status(skip_resp, 201)
        assert resp_json(skip_resp)["action"] == "skip"

        # accept 后创建完成的活动记录。
        activity_resp = client.post(
            "/api/v1/activities",
            token=student.token,
            json={
                "id": activity_1,
                "userId": student.id,
                "source": "normal",
                "sessionId": session_1,
                "reminderId": reminder_accept,
                "exerciseId": "ex_eye_20_20_20",
                "exerciseTitle": "20-20-20 护眼",
                "startedAt": "2026-12-17T12:10:15.000Z",
                "completedAt": "2026-12-17T12:10:35.000Z",
                "durationSeconds": 20,
            },
        )
        assert_status(activity_resp, 201)
        activity_data = resp_json(activity_resp)
        assert activity_data["id"] == activity_1
        assert activity_data["reminderId"] == reminder_accept
        assert activity_data["sessionId"] == session_1
        assert activity_data["durationSeconds"] == 20

        # skip 不生成活动记录；当前只有 1 条活动记录。
        sessions_list = resp_json(
            client.get(
                "/api/v1/sessions",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert {item["id"] for item in sessions_list} == {session_1, session_2}
        reminders_list = resp_json(
            client.get(
                "/api/v1/reminders",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert {item["id"] for item in reminders_list} == {
            reminder_accept,
            reminder_snooze,
            reminder_skip,
        }
        activities_list = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert [item["id"] for item in activities_list] == [activity_1]

        # 按读取日期过滤活动记录与提醒记录（UTC+8 自然日）。
        filtered_activities = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={
                    "userId": student.id,
                    "source": "normal",
                    "from": "2026-12-17",
                    "to": "2026-12-17",
                },
            )
        )
        assert [item["id"] for item in filtered_activities] == [activity_1]
        filtered_reminders = resp_json(
            client.get(
                "/api/v1/reminders",
                token=student.token,
                params={
                    "userId": student.id,
                    "source": "normal",
                    "from": "2026-12-17",
                    "to": "2026-12-17",
                },
            )
        )
        assert {item["id"] for item in filtered_reminders} == {
            reminder_accept,
            reminder_snooze,
            reminder_skip,
        }

        # 每日统计：UTC+8 连续自然日、分母 completed+skipped、snooze 不计入分母。
        stats_resp = client.get(
            "/api/v1/stats/daily",
            token=student.token,
            params={
                "userId": student.id,
                "source": "normal",
                "from": "2026-12-16",
                "to": "2026-12-18",
            },
        )
        assert_status(stats_resp, 200)
        stats = resp_json(stats_resp)
        assert [day["date"] for day in stats] == [
            "2026-12-16",
            "2026-12-17",
            "2026-12-18",
        ]
        day_16, day_17, day_18 = stats
        for day in (day_16, day_18):
            assert day["focusSeconds"] == 0
            assert day["focusSessionCount"] == 0
            assert day["completedBreakCount"] == 0
            assert day["skippedBreakCount"] == 0
            assert day["snoozedBreakCount"] == 0
            assert day["breakCompletionRate"] is None

        assert day_17["focusSeconds"] == 720
        assert day_17["focusSessionCount"] == 2
        assert day_17["completedBreakCount"] == 1
        assert day_17["skippedBreakCount"] == 1
        assert day_17["snoozedBreakCount"] == 1
        assert day_17["breakCompletionRate"] == 0.5

        # 省略 from/to 默认返回最近 7 天（UTC+8，含今天）。
        default_stats_resp = client.get(
            "/api/v1/stats/daily",
            token=student.token,
            params={"userId": student.id, "source": "normal"},
        )
        assert_status(default_stats_resp, 200)
        default_stats = resp_json(default_stats_resp)
        assert len(default_stats) == 7
        today_utc8 = (datetime.now(timezone.utc) + timedelta(hours=8)).date()
        expected_dates = [
            (today_utc8 - timedelta(days=6 - index)).isoformat()
            for index in range(7)
        ]
        assert [day["date"] for day in default_stats] == expected_dates

        # demo 来源统计与 normal 隔离。
        demo_stats = resp_json(
            client.get(
                "/api/v1/stats/daily",
                token=student.token,
                params={
                    "userId": student.id,
                    "source": "demo",
                    "from": "2026-12-16",
                    "to": "2026-12-18",
                },
            )
        )
        assert all(day["focusSeconds"] == 0 for day in demo_stats)
        assert all(day["breakCompletionRate"] is None for day in demo_stats)


def test_duplicate_submissions_are_idempotent(phase2_server):
    server = phase2_server
    student = register_student(server)
    session_id = f"sess_{secrets.token_hex(5)}"
    reminder_1 = f"rem_{secrets.token_hex(5)}"
    reminder_2 = f"rem_{secrets.token_hex(5)}"
    activity_1 = f"act_{secrets.token_hex(5)}"
    activity_2 = f"act_{secrets.token_hex(5)}"

    with new_client(server) as client:
        session_payload = {
            "id": session_id,
            "userId": student.id,
            "source": "normal",
            "status": "running",
            "plannedFocusSeconds": 600,
            "elapsedFocusSeconds": 0,
            "startedAt": "2026-12-17T04:00:00.000Z",
        }
        first_session = client.post(
            "/api/v1/sessions",
            token=student.token,
            json=session_payload,
        )
        assert_status(first_session, 201)
        duplicate_session = client.post(
            "/api/v1/sessions",
            token=student.token,
            json=session_payload,
        )
        assert_status(duplicate_session, 200)
        assert resp_json(duplicate_session)["id"] == session_id
        sessions = resp_json(
            client.get(
                "/api/v1/sessions",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert [item["id"] for item in sessions] == [session_id]

        reminder_payload = {
            "id": reminder_1,
            "userId": student.id,
            "sessionId": session_id,
            "source": "normal",
            "roundNo": 1,
            "attemptNo": 1,
            "action": "accept",
            "triggeredAt": "2026-12-17T04:00:00.000Z",
            "respondedAt": "2026-12-17T04:00:05.000Z",
        }
        first_reminder = client.post(
            "/api/v1/reminders",
            token=student.token,
            json=reminder_payload,
        )
        assert_status(first_reminder, 201)
        duplicate_reminder = client.post(
            "/api/v1/reminders",
            token=student.token,
            json={**reminder_payload, "id": f"rem_dup_{secrets.token_hex(4)}"},
        )
        assert_status(duplicate_reminder, 200)
        assert resp_json(duplicate_reminder)["id"] == reminder_1
        reminders = resp_json(
            client.get(
                "/api/v1/reminders",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert [item["id"] for item in reminders] == [reminder_1]

        activity_payload = {
            "id": activity_1,
            "userId": student.id,
            "source": "normal",
            "sessionId": session_id,
            "reminderId": reminder_1,
            "exerciseId": "ex_eye_20_20_20",
            "exerciseTitle": "20-20-20 护眼",
            "startedAt": "2026-12-17T04:00:10.000Z",
            "completedAt": "2026-12-17T04:00:30.000Z",
            "durationSeconds": 20,
        }
        first_activity = client.post(
            "/api/v1/activities",
            token=student.token,
            json=activity_payload,
        )
        assert_status(first_activity, 201)
        duplicate_by_id = client.post(
            "/api/v1/activities",
            token=student.token,
            json=activity_payload,
        )
        assert_status(duplicate_by_id, 200)
        assert resp_json(duplicate_by_id)["id"] == activity_1

        # 同一非空 reminderId 换新活动 ID 重复提交，仍返回已存在记录。
        duplicate_by_reminder = client.post(
            "/api/v1/activities",
            token=student.token,
            json={
                **activity_payload,
                "id": f"act_dup_{secrets.token_hex(4)}",
            },
        )
        assert_status(duplicate_by_reminder, 200)
        assert resp_json(duplicate_by_reminder)["id"] == activity_1
        activities = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert [item["id"] for item in activities] == [activity_1]

        # 另一条提醒对应另一条活动记录，重复提交非空 reminderId 同样幂等。
        second_reminder_resp = client.post(
            "/api/v1/reminders",
            token=student.token,
            json={
                "id": reminder_2,
                "userId": student.id,
                "sessionId": session_id,
                "source": "normal",
                "roundNo": 2,
                "attemptNo": 1,
                "action": "accept",
                "triggeredAt": "2026-12-17T04:10:00.000Z",
                "respondedAt": "2026-12-17T04:10:05.000Z",
            },
        )
        assert_status(second_reminder_resp, 201)
        second_activity_resp = client.post(
            "/api/v1/activities",
            token=student.token,
            json={
                **activity_payload,
                "id": activity_2,
                "reminderId": reminder_2,
                "startedAt": "2026-12-17T04:10:10.000Z",
                "completedAt": "2026-12-17T04:10:30.000Z",
            },
        )
        assert_status(second_activity_resp, 201)
        duplicate_second = client.post(
            "/api/v1/activities",
            token=student.token,
            json={
                **activity_payload,
                "id": f"act_dup2_{secrets.token_hex(4)}",
                "reminderId": reminder_2,
                "startedAt": "2026-12-17T04:10:10.000Z",
                "completedAt": "2026-12-17T04:10:30.000Z",
            },
        )
        assert_status(duplicate_second, 200)
        assert resp_json(duplicate_second)["id"] == activity_2
        activities_after = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert {item["id"] for item in activities_after} == {
            activity_1,
            activity_2,
        }
