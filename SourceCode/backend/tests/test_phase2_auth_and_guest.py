"""第二阶段：游客访问、认证流程、跨用户隔离与管理员界面权限。"""

from __future__ import annotations

import secrets

from phase2_support import (
    assert_no_password_fields,
    assert_status,
    extract_list,
    login_account,
    login_admin,
    new_client,
    register_student,
    resp_json,
    set_cookie_header_text,
    unique_username,
)


def test_health_and_guest_frontend_entry(phase2_server):
    server = phase2_server
    assert server.db_path.is_file(), "全栈服务启动后应创建临时 SQLite 数据库文件"
    with new_client(server) as guest:
        health = guest.get("/api/v1/health")
        assert_status(health, 200)

        root = guest.get("/")
        assert_status(root, (301, 302, 303, 307, 308))
        location = root.headers.get("location", "")
        assert location, "访问 / 应重定向到 /studywell/"
        assert location.rstrip("/").endswith("/studywell"), f"重定向目标不正确: {location}"

        page = guest.get("/studywell/")
        assert_status(page, 200)
        assert "StudyWell Phase2 Fixture" in page.text


def test_guest_identity_and_access_boundaries(phase2_server):
    server = phase2_server
    student = register_student(server)

    with new_client(server) as guest:
        me = guest.get("/api/v1/auth/me")
        assert_status(me, 200)
        assert resp_json(me) == {"authenticated": False, "user": None}

        # 未登录或无效 Token 调用管理接口返回 401。
        assert_status(guest.get("/api/v1/admin/users"), 401)
        assert_status(guest.get("/api/v1/admin/feedbacks"), 401)
        assert_status(
            guest.get("/api/v1/admin/users", token="invalid.token.value"),
            401,
        )

        # 游客可访问 demo-user、normal-user 与 guest-* 前缀的数据。
        for user_id, source in (
            ("demo-user", "demo"),
            ("normal-user", "normal"),
            ("guest-phase2", "normal"),
        ):
            resp = guest.get(
                "/api/v1/sessions",
                params={"userId": user_id, "source": source},
            )
            assert_status(resp, 200)
            assert isinstance(resp_json(resp), list), "游客查询游客 userId 会话应返回数组"

        # 游客可在 demo-user 上创建演示会话。
        guest_session_id = f"sess_guest_{secrets.token_hex(4)}"
        created = guest.post(
            "/api/v1/sessions",
            json={
                "id": guest_session_id,
                "userId": "demo-user",
                "source": "demo",
                "status": "running",
                "plannedFocusSeconds": 10,
                "elapsedFocusSeconds": 0,
                "startedAt": "2026-12-17T04:00:00.000Z",
            },
        )
        assert_status(created, 201)
        created_data = resp_json(created)
        assert created_data["id"] == guest_session_id
        assert created_data["userId"] == "demo-user"
        assert created_data["source"] == "demo"

        # 游客访问已注册学生数据返回 401。
        assert_status(
            guest.get(
                "/api/v1/sessions",
                params={"userId": student.id, "source": "normal"},
            ),
            401,
        )
        assert_status(guest.get(f"/api/v1/users/{student.id}/setting"), 401)
        assert_status(
            guest.get(
                "/api/v1/stats/daily",
                params={"userId": student.id, "source": "normal"},
            ),
            401,
        )
        assert_status(
            guest.get(
                "/api/v1/feedbacks",
                params={"userId": student.id, "source": "normal"},
            ),
            401,
        )


def test_register_login_me_logout_and_duplicate(phase2_server):
    server = phase2_server
    username = unique_username("auth")
    password = "Phase2Pass!2026"

    with new_client(server) as client:
        reg = client.post(
            "/api/v1/auth/register",
            json={
                "username": username,
                "password": password,
                "displayName": "认证测试学生",
            },
        )
        assert_status(reg, 201)
        payload = resp_json(reg)
        assert isinstance(payload, dict)
        user = payload["user"]
        token = payload["token"]
        assert user["username"] == username
        assert user["role"] == "student"
        assert user["isActive"] is True
        assert_no_password_fields(payload)
        cookie_text = set_cookie_header_text(reg).lower()
        assert "studywell_token=" in cookie_text, "注册应写入 studywell_token Cookie"
        assert "httponly" in cookie_text, "studywell_token Cookie 应为 HttpOnly"
        assert client.cookies.get("studywell_token")

        # 注册后 Cookie 即可访问 /auth/me。
        me_cookie = client.get("/api/v1/auth/me")
        assert_status(me_cookie, 200)
        me_cookie_data = resp_json(me_cookie)
        assert me_cookie_data["authenticated"] is True
        assert me_cookie_data["user"]["id"] == user["id"]

        # 重名注册返回 409。
        duplicate = client.post(
            "/api/v1/auth/register",
            json={"username": username, "password": password},
        )
        assert_status(duplicate, 409)

        # 密码过短被拒绝（具体校验状态码以实际契约为准，合理范围为 400/422）。
        short_username = unique_username("short")
        short = client.post(
            "/api/v1/auth/register",
            json={"username": short_username, "password": "12345"},
        )
        assert_status(short, (400, 422))
        assert_status(
            client.post(
                "/api/v1/auth/login",
                json={"username": short_username, "password": "12345"},
            ),
            401,
        )

        # 错误密码登录返回 401。
        wrong = client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": "WrongPass_123"},
        )
        assert_status(wrong, 401)

        # 登出返回 200 并清除 Cookie。
        logout_resp = client.post("/api/v1/auth/logout")
        assert_status(logout_resp, 200)
        assert resp_json(logout_resp) == {"ok": True}
        assert not client.cookies.get("studywell_token")
        me_after_logout = client.get("/api/v1/auth/me")
        assert_status(me_after_logout, 200)
        assert resp_json(me_after_logout) == {"authenticated": False, "user": None}

        # Cookie 登录流程。
        login_cookie = client.post(
            "/api/v1/auth/login",
            json={"username": username, "password": password},
        )
        assert_status(login_cookie, 200)
        login_payload = resp_json(login_cookie)
        assert login_payload["user"]["id"] == user["id"]
        assert isinstance(login_payload["token"], str) and login_payload["token"]
        assert client.cookies.get("studywell_token")
        me_after_login = client.get("/api/v1/auth/me")
        assert_status(me_after_login, 200)
        me_data = resp_json(me_after_login)
        assert me_data["authenticated"] is True
        assert me_data["user"]["id"] == user["id"]

    # Bearer Token 登录流程。
    with new_client(server) as bearer_client:
        me_bearer = bearer_client.get("/api/v1/auth/me", token=token)
        assert_status(me_bearer, 200)
        bearer_data = resp_json(me_bearer)
        assert bearer_data["authenticated"] is True
        assert bearer_data["user"]["id"] == user["id"]
        admin_attempt = bearer_client.get("/api/v1/admin/users", token=token)
        assert_status(admin_attempt, 403)


def _create_running_session(
    client,
    token,
    *,
    session_id: str,
    user_id: str,
    source: str,
    planned_focus_seconds: int = 600,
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
            "startedAt": "2026-12-17T03:50:00.000Z",
        },
    )


def test_student_cross_user_access_and_data_isolation(phase2_server):
    server = phase2_server
    student_a = register_student(server)
    student_b = register_student(server)

    session_a_normal = f"sess_a_norm_{secrets.token_hex(4)}"
    session_a_demo = f"sess_a_demo_{secrets.token_hex(4)}"
    session_b = f"sess_b_{secrets.token_hex(4)}"
    reminder_a = f"rem_a_{secrets.token_hex(4)}"
    activity_a = f"act_a_{secrets.token_hex(4)}"

    with new_client(server) as client:
        # 学生 A 写入 normal 与 demo 数据。
        resp = _create_running_session(
            client, student_a.token, session_id=session_a_normal,
            user_id=student_a.id, source="normal",
        )
        assert_status(resp, 201)
        resp = client.patch(
            f"/api/v1/sessions/{session_a_normal}",
            token=student_a.token,
            json={
                "status": "ended",
                "elapsedFocusSeconds": 120,
                "endedAt": "2026-12-17T04:00:00.000Z",
            },
        )
        assert_status(resp, 200)

        resp = _create_running_session(
            client, student_a.token, session_id=session_a_demo,
            user_id=student_a.id, source="demo", planned_focus_seconds=30,
        )
        assert_status(resp, 201)
        resp = client.patch(
            f"/api/v1/sessions/{session_a_demo}",
            token=student_a.token,
            json={
                "status": "completed",
                "elapsedFocusSeconds": 30,
                "endedAt": "2026-12-17T03:51:00.000Z",
            },
        )
        assert_status(resp, 200)

        resp = client.post(
            "/api/v1/reminders",
            token=student_a.token,
            json={
                "id": reminder_a,
                "userId": student_a.id,
                "sessionId": session_a_normal,
                "source": "normal",
                "roundNo": 1,
                "attemptNo": 1,
                "action": "accept",
                "triggeredAt": "2026-12-17T04:00:05.000Z",
                "respondedAt": "2026-12-17T04:00:10.000Z",
            },
        )
        assert_status(resp, 201)
        resp = client.post(
            "/api/v1/activities",
            token=student_a.token,
            json={
                "id": activity_a,
                "userId": student_a.id,
                "source": "normal",
                "sessionId": session_a_normal,
                "reminderId": reminder_a,
                "exerciseId": "ex_eye_20_20_20",
                "exerciseTitle": "20-20-20 护眼",
                "startedAt": "2026-12-17T04:00:15.000Z",
                "completedAt": "2026-12-17T04:00:35.000Z",
                "durationSeconds": 20,
            },
        )
        assert_status(resp, 201)

        # 学生 B 写入自己的会话。
        resp = _create_running_session(
            client, student_b.token, session_id=session_b,
            user_id=student_b.id, source="normal",
        )
        assert_status(resp, 201)
        resp = client.patch(
            f"/api/v1/sessions/{session_b}",
            token=student_b.token,
            json={
                "status": "ended",
                "elapsedFocusSeconds": 60,
                "endedAt": "2026-12-17T06:00:00.000Z",
            },
        )
        assert_status(resp, 200)

        # A 只能看到自己的 normal 与 demo 数据，且统计按 source 隔离。
        a_sessions = client.get(
            "/api/v1/sessions",
            token=student_a.token,
            params={"userId": student_a.id, "source": "normal"},
        )
        assert_status(a_sessions, 200)
        assert {item["id"] for item in resp_json(a_sessions)} == {session_a_normal}

        a_demo_sessions = client.get(
            "/api/v1/sessions",
            token=student_a.token,
            params={"userId": student_a.id, "source": "demo"},
        )
        assert_status(a_demo_sessions, 200)
        assert {item["id"] for item in resp_json(a_demo_sessions)} == {session_a_demo}

        stats_a_normal = client.get(
            "/api/v1/stats/daily",
            token=student_a.token,
            params={
                "userId": student_a.id,
                "source": "normal",
                "from": "2026-12-17",
                "to": "2026-12-17",
            },
        )
        assert_status(stats_a_normal, 200)
        normal_day = resp_json(stats_a_normal)[0]
        assert normal_day["focusSeconds"] == 120
        assert normal_day["focusSessionCount"] == 1
        assert normal_day["completedBreakCount"] == 1
        assert normal_day["breakCompletionRate"] == 1.0

        stats_a_demo = client.get(
            "/api/v1/stats/daily",
            token=student_a.token,
            params={
                "userId": student_a.id,
                "source": "demo",
                "from": "2026-12-17",
                "to": "2026-12-17",
            },
        )
        assert_status(stats_a_demo, 200)
        demo_day = resp_json(stats_a_demo)[0]
        assert demo_day["focusSeconds"] == 30
        assert demo_day["focusSessionCount"] == 1
        assert demo_day["completedBreakCount"] == 0
        assert demo_day["breakCompletionRate"] is None

        # A 访问或修改 B 的数据均返回 403。
        assert_status(
            client.get(
                "/api/v1/sessions",
                token=student_a.token,
                params={"userId": student_b.id, "source": "normal"},
            ),
            403,
        )
        assert_status(
            client.get(
                "/api/v1/stats/daily",
                token=student_a.token,
                params={"userId": student_b.id, "source": "normal"},
            ),
            403,
        )
        assert_status(
            client.get(f"/api/v1/users/{student_b.id}/setting", token=student_a.token),
            403,
        )
        assert_status(
            client.put(
                f"/api/v1/users/{student_b.id}/setting",
                token=student_a.token,
                json={
                    "normalFocusMinutes": 45,
                    "normalSnoozeMinutes": 5,
                    "demoFocusSeconds": 10,
                    "demoSnoozeSeconds": 5,
                    "reminderEnabled": True,
                    "soundEnabled": True,
                },
            ),
            403,
        )
        assert_status(
            client.patch(
                f"/api/v1/sessions/{session_b}",
                token=student_a.token,
                json={"status": "ended", "elapsedFocusSeconds": 1},
            ),
            403,
        )
        assert_status(
            client.delete(f"/api/v1/sessions/{session_b}", token=student_a.token),
            403,
        )
        assert_status(
            client.post(
                "/api/v1/sessions",
                token=student_a.token,
                json={
                    "id": f"sess_cross_{secrets.token_hex(4)}",
                    "userId": student_b.id,
                    "source": "normal",
                    "status": "running",
                    "plannedFocusSeconds": 60,
                    "elapsedFocusSeconds": 0,
                    "startedAt": "2026-12-17T04:00:00.000Z",
                },
            ),
            403,
        )
        assert_status(
            client.get(
                "/api/v1/feedbacks",
                token=student_a.token,
                params={"userId": student_b.id, "source": "normal"},
            ),
            403,
        )

        # B 也不能越权访问或修改 A 的资源。
        assert_status(
            client.get(
                "/api/v1/sessions",
                token=student_b.token,
                params={"userId": student_a.id, "source": "normal"},
            ),
            403,
        )
        assert_status(
            client.patch(
                f"/api/v1/sessions/{session_a_normal}",
                token=student_b.token,
                json={"status": "ended", "elapsedFocusSeconds": 1},
            ),
            403,
        )
        assert_status(
            client.delete(f"/api/v1/reminders/{reminder_a}", token=student_b.token),
            403,
        )
        assert_status(
            client.patch(
                f"/api/v1/activities/{activity_a}",
                token=student_b.token,
                json={"durationSeconds": 999},
            ),
            403,
        )
        assert_status(
            client.get(
                "/api/v1/sessions",
                token=student_b.token,
                params={"userId": student_b.id, "source": "normal"},
            ),
            200,
        )
        b_sessions = client.get(
            "/api/v1/sessions",
            token=student_b.token,
            params={"userId": student_b.id, "source": "normal"},
        )
        assert {item["id"] for item in resp_json(b_sessions)} == {session_b}

        # 未被越权操作破坏：A 的资源仍在。
        a_after = client.get(
            "/api/v1/sessions",
            token=student_a.token,
            params={"userId": student_a.id, "source": "normal"},
        )
        assert_status(a_after, 200)
        assert {item["id"] for item in resp_json(a_after)} == {session_a_normal}
        a_activities = client.get(
            "/api/v1/activities",
            token=student_a.token,
            params={"userId": student_a.id, "source": "normal"},
        )
        assert_status(a_activities, 200)
        assert {item["id"] for item in resp_json(a_activities)} == {activity_a}


def test_student_cannot_call_admin_endpoints(phase2_server):
    server = phase2_server
    student = register_student(server)
    admin_user, admin_token = login_admin(server)

    with new_client(server) as client:
        with new_client(server) as guest:
            assert_status(guest.get("/api/v1/admin/users"), 401)
            assert_status(
                guest.post(
                    "/api/v1/admin/exercises",
                    json={
                        "title": "未授权动作",
                        "category": "eye",
                        "durationSeconds": 20,
                        "demoDurationSeconds": 5,
                        "sceneTip": "测试",
                        "steps": ["步骤"],
                        "benefit": "测试",
                    },
                ),
                401,
            )
            assert_status(
                guest.get(
                    "/api/v1/admin/users",
                    token="invalid.token.value",
                ),
                401,
            )

        assert_status(client.get("/api/v1/admin/users", token=student.token), 403)
        assert_status(client.get("/api/v1/admin/feedbacks", token=student.token), 403)
        assert_status(
            client.patch(
                f"/api/v1/admin/users/{student.id}/status",
                token=student.token,
                json={"isActive": False},
            ),
            403,
        )
        assert_status(
            client.post(
                "/api/v1/admin/exercises",
                token=student.token,
                json={
                    "title": "学生越权动作",
                    "category": "eye",
                    "durationSeconds": 20,
                    "demoDurationSeconds": 5,
                    "sceneTip": "测试",
                    "steps": ["步骤"],
                    "benefit": "测试",
                },
            ),
            403,
        )
        assert_status(
            client.delete("/api/v1/admin/feedbacks/nonexistent", token=student.token),
            403,
        )

        # 学生越权调用后数据未发生改动。
        users_resp = client.get("/api/v1/admin/users", token=admin_token)
        assert_status(users_resp, 200)
        users = extract_list(resp_json(users_resp), "users", "items", "data")
        target = next((u for u in users if isinstance(u, dict) and u.get("id") == student.id), None)
        assert target is not None, "管理员用户列表应包含注册学生"
        assert target.get("isActive") is True
        assert_no_password_fields(resp_json(users_resp))
        exercises = client.get("/api/v1/exercises")
        assert_status(exercises, 200)
        assert len(resp_json(exercises)) == 6
        admin_me = client.get("/api/v1/auth/me", token=admin_token)
        assert_status(admin_me, 200)
        assert resp_json(admin_me)["user"]["id"] == admin_user["id"]


def test_admin_manage_users_status_and_self_disable(phase2_server):
    server = phase2_server
    student = register_student(server)
    other = register_student(server)
    admin_user, admin_token = login_admin(server)

    with new_client(server) as client:
        users_resp = client.get("/api/v1/admin/users", token=admin_token)
        assert_status(users_resp, 200)
        users = extract_list(resp_json(users_resp), "users", "items", "data")
        user_ids = {u.get("id") for u in users if isinstance(u, dict)}
        assert {student.id, other.id, admin_user["id"]}.issubset(user_ids)
        assert_no_password_fields(resp_json(users_resp))

        # 管理员禁用学生 A。
        disable = client.patch(
            f"/api/v1/admin/users/{student.id}/status",
            token=admin_token,
            json={"isActive": False},
        )
        assert_status(disable, 200)
        users_after_disable = resp_json(
            client.get("/api/v1/admin/users", token=admin_token)
        )
        users_list = extract_list(users_after_disable, "users", "items", "data")
        disabled_item = next(u for u in users_list if u.get("id") == student.id)
        assert disabled_item.get("isActive") is False

        # 禁用后旧 Token 立即 403，登录也返回 403。
        assert_status(client.get("/api/v1/auth/me", token=student.token), 403)
        assert_status(
            client.get(
                "/api/v1/sessions",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            ),
            403,
        )
        assert_status(client.get("/api/v1/admin/users", token=student.token), 403)
        disabled_login = client.post(
            "/api/v1/auth/login",
            json={"username": student.username, "password": student.password},
        )
        assert_status(disabled_login, 403)

        # 管理员重新启用后恢复正常登录与查询。
        enable = client.patch(
            f"/api/v1/admin/users/{student.id}/status",
            token=admin_token,
            json={"isActive": True},
        )
        assert_status(enable, 200)
        login_payload = login_account(server, student.username, student.password)
        assert login_payload["user"]["id"] == student.id
        me = client.get("/api/v1/auth/me", token=login_payload["token"])
        assert_status(me, 200)
        assert resp_json(me)["authenticated"] is True

        # 管理员不能禁用自己，返回 400 且自身仍可访问管理接口。
        self_disable = client.patch(
            f"/api/v1/admin/users/{admin_user['id']}/status",
            token=admin_token,
            json={"isActive": False},
        )
        assert_status(self_disable, 400)
        still_admin = client.get("/api/v1/admin/users", token=admin_token)
        assert_status(still_admin, 200)
        assert_no_password_fields(resp_json(still_admin))
