"""第二阶段：修改 / 删除纠错、关联置空与统计重算。"""

from __future__ import annotations

import secrets

from phase2_support import (
    assert_same_instant,
    assert_status,
    new_client,
    register_student,
    resp_json,
)


def _setup_correction_scenario(server, account):
    session_id = f"sess_{secrets.token_hex(5)}"
    reminder_accept = f"rem_accept_{secrets.token_hex(4)}"
    reminder_skip = f"rem_skip_{secrets.token_hex(4)}"
    reminder_snooze = f"rem_snooze_{secrets.token_hex(4)}"
    activity_id = f"act_{secrets.token_hex(5)}"

    with new_client(server) as client:
        resp = client.post(
            "/api/v1/sessions",
            token=account.token,
            json={
                "id": session_id,
                "userId": account.id,
                "source": "normal",
                "status": "running",
                "plannedFocusSeconds": 600,
                "elapsedFocusSeconds": 0,
                "startedAt": "2026-12-17T03:50:00.000Z",
            },
        )
        assert_status(resp, 201)
        resp = client.patch(
            f"/api/v1/sessions/{session_id}",
            token=account.token,
            json={
                "status": "completed",
                "elapsedFocusSeconds": 600,
                "endedAt": "2026-12-17T04:00:00.000Z",
            },
        )
        assert_status(resp, 200)

        for reminder_id, round_no, action, triggered_at, responded_at in (
            (
                reminder_accept,
                1,
                "accept",
                "2026-12-17T04:00:00.000Z",
                "2026-12-17T04:00:05.000Z",
            ),
            (
                reminder_skip,
                2,
                "skip",
                "2026-12-17T04:10:00.000Z",
                "2026-12-17T04:10:02.000Z",
            ),
            (
                reminder_snooze,
                3,
                "snooze",
                "2026-12-17T04:20:00.000Z",
                "2026-12-17T04:20:03.000Z",
            ),
        ):
            resp = client.post(
                "/api/v1/reminders",
                token=account.token,
                json={
                    "id": reminder_id,
                    "userId": account.id,
                    "sessionId": session_id,
                    "source": "normal",
                    "roundNo": round_no,
                    "attemptNo": 1,
                    "action": action,
                    "triggeredAt": triggered_at,
                    "respondedAt": responded_at,
                },
            )
            assert_status(resp, 201)

        resp = client.post(
            "/api/v1/activities",
            token=account.token,
            json={
                "id": activity_id,
                "userId": account.id,
                "source": "normal",
                "sessionId": session_id,
                "reminderId": reminder_accept,
                "exerciseId": "ex_eye_20_20_20",
                "exerciseTitle": "20-20-20 护眼",
                "startedAt": "2026-12-17T04:05:00.000Z",
                "completedAt": "2026-12-17T04:06:00.000Z",
                "durationSeconds": 20,
            },
        )
        assert_status(resp, 201)

    return {
        "session_id": session_id,
        "reminder_accept": reminder_accept,
        "reminder_skip": reminder_skip,
        "reminder_snooze": reminder_snooze,
        "activity_id": activity_id,
    }


def _day_stats(client, token, user_id: str, day: str = "2026-12-17") -> dict:
    resp = client.get(
        "/api/v1/stats/daily",
        token=token,
        params={
            "userId": user_id,
            "source": "normal",
            "from": day,
            "to": day,
        },
    )
    assert_status(resp, 200)
    days = resp_json(resp)
    assert len(days) == 1
    assert days[0]["date"] == day
    return days[0]


def test_patch_activity_validation_and_auto_title(phase2_server):
    server = phase2_server
    student = register_student(server)
    ids = _setup_correction_scenario(server, student)
    activity_id = ids["activity_id"]

    with new_client(server) as client:
        before = _day_stats(client, student.token, student.id)
        assert before == {
            "date": "2026-12-17",
            "focusSeconds": 600,
            "focusSessionCount": 1,
            "completedBreakCount": 1,
            "skippedBreakCount": 1,
            "snoozedBreakCount": 1,
            "breakCompletionRate": 0.5,
        }

        # 修改 exerciseId 且不传 exerciseTitle 时，自动同步动作标题。
        patch_exercise = client.patch(
            f"/api/v1/activities/{activity_id}",
            token=student.token,
            json={"exerciseId": "ex_breathing_444"},
        )
        assert_status(patch_exercise, 200)
        patched = resp_json(patch_exercise)
        assert patched["exerciseId"] == "ex_breathing_444"
        assert patched["exerciseTitle"] == "4-4-4 深呼吸"
        assert isinstance(patched.get("updatedAt"), str) and patched["updatedAt"]

        listed = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert len(listed) == 1
        assert listed[0]["exerciseId"] == "ex_breathing_444"
        assert listed[0]["exerciseTitle"] == "4-4-4 深呼吸"

        # completedAt 置 null 后不再计入完成次数：仅剩 skip 在分母，达标率 0.0。
        clear_completed = client.patch(
            f"/api/v1/activities/{activity_id}",
            token=student.token,
            json={"completedAt": None},
        )
        assert_status(clear_completed, 200)
        assert resp_json(clear_completed)["completedAt"] is None
        after_null = _day_stats(client, student.token, student.id)
        assert after_null == {
            "date": "2026-12-17",
            "focusSeconds": 600,
            "focusSessionCount": 1,
            "completedBreakCount": 0,
            "skippedBreakCount": 1,
            "snoozedBreakCount": 1,
            "breakCompletionRate": 0.0,
        }

        # 恢复 completedAt 后完成次数与达标率恢复。
        restore_completed = client.patch(
            f"/api/v1/activities/{activity_id}",
            token=student.token,
            json={"completedAt": "2026-12-17T04:06:00.000Z"},
        )
        assert_status(restore_completed, 200)
        restored = _day_stats(client, student.token, student.id)
        assert restored["completedBreakCount"] == 1
        assert restored["breakCompletionRate"] == 0.5

        # 非法时长与完成时间早于开始时间返回 400，且数据不被修改。
        assert_status(
            client.patch(
                f"/api/v1/activities/{activity_id}",
                token=student.token,
                json={"durationSeconds": -1},
            ),
            400,
        )
        assert_status(
            client.patch(
                f"/api/v1/activities/{activity_id}",
                token=student.token,
                json={"completedAt": "2026-12-17T04:04:00.000Z"},
            ),
            400,
        )
        unchanged = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )[0]
        assert unchanged["durationSeconds"] == 20
        assert unchanged["exerciseId"] == "ex_breathing_444"
        assert_same_instant(unchanged["completedAt"], "2026-12-17T04:06:00.000Z")
        assert_same_instant(unchanged["startedAt"], "2026-12-17T04:05:00.000Z")


def test_delete_session_reminder_activity_recomputes_stats_and_nulls_links(phase2_server):
    server = phase2_server
    student = register_student(server)
    ids = _setup_correction_scenario(server, student)
    session_id = ids["session_id"]
    reminder_accept = ids["reminder_accept"]
    activity_id = ids["activity_id"]

    with new_client(server) as client:
        before = _day_stats(client, student.token, student.id)
        assert before["focusSeconds"] == 600
        assert before["completedBreakCount"] == 1
        assert before["skippedBreakCount"] == 1
        assert before["snoozedBreakCount"] == 1
        assert before["breakCompletionRate"] == 0.5

        # 删除单条提醒：活动记录保留，reminderId 置 null，sessionId 保留。
        assert_status(
            client.delete(f"/api/v1/reminders/{reminder_accept}", token=student.token),
            204,
        )
        assert_status(
            client.delete(f"/api/v1/reminders/{reminder_accept}", token=student.token),
            204,
        )
        reminders_after = resp_json(
            client.get(
                "/api/v1/reminders",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert {item["id"] for item in reminders_after} == {
            ids["reminder_skip"],
            ids["reminder_snooze"],
        }
        activities_after_reminder = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert len(activities_after_reminder) == 1
        activity = activities_after_reminder[0]
        assert activity["id"] == activity_id
        assert activity["reminderId"] is None
        assert activity["sessionId"] == session_id
        assert activity["completedAt"] is not None
        stats_after_reminder = _day_stats(client, student.token, student.id)
        assert stats_after_reminder["completedBreakCount"] == 1
        assert stats_after_reminder["skippedBreakCount"] == 1
        assert stats_after_reminder["snoozedBreakCount"] == 1
        assert stats_after_reminder["focusSeconds"] == 600
        assert stats_after_reminder["breakCompletionRate"] == 0.5

        # 删除专注会话：级联删除提醒，活动记录保留且 sessionId/reminderId 同时置 null。
        assert_status(
            client.delete(f"/api/v1/sessions/{session_id}", token=student.token),
            204,
        )
        assert_status(
            client.delete(f"/api/v1/sessions/{session_id}", token=student.token),
            204,
        )
        sessions_after = resp_json(
            client.get(
                "/api/v1/sessions",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert sessions_after == []
        reminders_after_session = resp_json(
            client.get(
                "/api/v1/reminders",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert reminders_after_session == []
        activities_after_session = resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert len(activities_after_session) == 1
        preserved = activities_after_session[0]
        assert preserved["id"] == activity_id
        assert preserved["sessionId"] is None
        assert preserved["reminderId"] is None
        assert_same_instant(preserved["completedAt"], "2026-12-17T04:06:00.000Z")
        assert preserved["durationSeconds"] == 20
        assert preserved["exerciseId"] == "ex_eye_20_20_20"
        assert preserved["exerciseTitle"] == "20-20-20 护眼"

        stats_after_session = _day_stats(client, student.token, student.id)
        assert stats_after_session == {
            "date": "2026-12-17",
            "focusSeconds": 0,
            "focusSessionCount": 0,
            "completedBreakCount": 1,
            "skippedBreakCount": 0,
            "snoozedBreakCount": 0,
            "breakCompletionRate": 1.0,
        }

        # 删除活动记录后完成次数清零，分母为 0 时达标率为 null。
        assert_status(
            client.delete(f"/api/v1/activities/{activity_id}", token=student.token),
            204,
        )
        assert_status(
            client.delete(f"/api/v1/activities/{activity_id}", token=student.token),
            204,
        )
        assert resp_json(
            client.get(
                "/api/v1/activities",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        ) == []
        stats_final = _day_stats(client, student.token, student.id)
        assert stats_final == {
            "date": "2026-12-17",
            "focusSeconds": 0,
            "focusSessionCount": 0,
            "completedBreakCount": 0,
            "skippedBreakCount": 0,
            "snoozedBreakCount": 0,
            "breakCompletionRate": None,
        }

        # 删除不存在资源同样返回 204（幂等）。
        assert_status(
            client.delete("/api/v1/sessions/not-exist", token=student.token),
            204,
        )
        assert_status(
            client.delete("/api/v1/reminders/not-exist", token=student.token),
            204,
        )
        assert_status(
            client.delete("/api/v1/activities/not-exist", token=student.token),
            204,
        )
