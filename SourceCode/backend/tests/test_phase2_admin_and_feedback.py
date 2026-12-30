"""第二阶段：动作库接口、管理员动作库维护与用户反馈流程。"""

from __future__ import annotations

import secrets

from phase2_support import (
    assert_no_password_fields,
    assert_status,
    extract_list,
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


def test_exercises_builtin_and_admin_crud_restrict_delete(phase2_server):
    server = phase2_server
    student = register_student(server)
    _admin_user, admin_token = login_admin(server)

    with new_client(server) as client:
        # 初始动作库为 6 条内置动作，字段与契约一致。
        exercises_resp = client.get("/api/v1/exercises")
        assert_status(exercises_resp, 200)
        exercises = resp_json(exercises_resp)
        assert isinstance(exercises, list)
        assert len(exercises) == 6
        assert {item["id"] for item in exercises} == BUILTIN_EXERCISE_IDS
        for item in exercises:
            assert item["isBuiltIn"] is True
            assert isinstance(item["steps"], list) and item["steps"]
            assert item["category"] in {
                "cervical",
                "eye",
                "shoulder",
                "wrist",
                "ankle",
                "breathing",
            }
            assert item["durationSeconds"] > 0
            assert item["demoDurationSeconds"] > 0

        custom_payload = {
            "title": "自定义肩颈拉伸",
            "category": "shoulder",
            "durationSeconds": 45,
            "demoDurationSeconds": 5,
            "sceneTip": "验收测试场景提示",
            "steps": ["步骤一", "步骤二"],
            "benefit": "验收测试收益说明",
        }

        # 学生调用管理动作库接口返回 403。
        assert_status(
            client.post(
                "/api/v1/admin/exercises",
                token=student.token,
                json=custom_payload,
            ),
            403,
        )

        # 管理员创建自定义动作。
        create_resp = client.post(
            "/api/v1/admin/exercises",
            token=admin_token,
            json=custom_payload,
        )
        assert_status(create_resp, 201)
        created_json = resp_json(create_resp)
        if isinstance(created_json, dict) and isinstance(created_json.get("id"), str):
            custom_id = created_json["id"]
        else:
            listed = resp_json(client.get("/api/v1/exercises"))
            match = next(
                (item for item in listed if item.get("title") == custom_payload["title"]),
                None,
            )
            assert match is not None, f"管理员创建动作后应可在动作库查询到: {created_json!r}"
            custom_id = match["id"]

        listed = resp_json(client.get("/api/v1/exercises"))
        custom_item = next(
            (item for item in listed if item.get("id") == custom_id),
            None,
        )
        assert custom_item is not None
        assert custom_item["title"] == custom_payload["title"]
        assert custom_item["category"] == "shoulder"
        assert custom_item["durationSeconds"] == 45
        assert custom_item["demoDurationSeconds"] == 5
        assert custom_item["sceneTip"] == custom_payload["sceneTip"]
        assert custom_item["steps"] == custom_payload["steps"]
        assert custom_item["benefit"] == custom_payload["benefit"]
        assert custom_item["isBuiltIn"] is False

        # 管理员编辑自定义动作。
        patch_resp = client.patch(
            f"/api/v1/admin/exercises/{custom_id}",
            token=admin_token,
            json={"title": "自定义肩颈拉伸（更新）", "durationSeconds": 50},
        )
        assert_status(patch_resp, 200)
        listed = resp_json(client.get("/api/v1/exercises"))
        updated_item = next(item for item in listed if item.get("id") == custom_id)
        assert updated_item["title"] == "自定义肩颈拉伸（更新）"
        assert updated_item["durationSeconds"] == 50

        # 管理员删除未被引用的自定义动作返回 204。
        delete_resp = client.delete(
            f"/api/v1/admin/exercises/{custom_id}",
            token=admin_token,
        )
        assert_status(delete_resp, 204)
        listed = resp_json(client.get("/api/v1/exercises"))
        assert all(item.get("id") != custom_id for item in listed)
        assert {item["id"] for item in listed} == BUILTIN_EXERCISE_IDS

        # 被历史活动记录引用的自定义动作删除返回 409。
        second_payload = {
            **custom_payload,
            "title": "被引用自定义动作",
            "category": "eye",
            "durationSeconds": 25,
        }
        second_create = client.post(
            "/api/v1/admin/exercises",
            token=admin_token,
            json=second_payload,
        )
        assert_status(second_create, 201)
        listed = resp_json(client.get("/api/v1/exercises"))
        second_item = next(
            item for item in listed if item.get("title") == second_payload["title"]
        )
        second_id = second_item["id"]

        activity_resp = client.post(
            "/api/v1/activities",
            token=student.token,
            json={
                "id": f"act_custom_{secrets.token_hex(4)}",
                "userId": student.id,
                "source": "normal",
                "sessionId": None,
                "reminderId": None,
                "exerciseId": second_id,
                "exerciseTitle": second_payload["title"],
                "startedAt": "2026-12-17T04:00:00.000Z",
                "completedAt": "2026-12-17T04:00:25.000Z",
                "durationSeconds": 25,
            },
        )
        assert_status(activity_resp, 201)

        restrict_resp = client.delete(
            f"/api/v1/admin/exercises/{second_id}",
            token=admin_token,
        )
        assert_status(restrict_resp, 409)
        listed = resp_json(client.get("/api/v1/exercises"))
        assert any(item.get("id") == second_id for item in listed)

        # 管理员创建动作时非法 category 被校验拒绝。
        bad_payload = {**custom_payload, "category": "neck"}
        bad_resp = client.post(
            "/api/v1/admin/exercises",
            token=admin_token,
            json=bad_payload,
        )
        assert_status(bad_resp, (400, 422))


def test_feedback_submit_validation_and_admin_management(phase2_server):
    server = phase2_server
    student = register_student(server)
    _admin_user, admin_token = login_admin(server)

    with new_client(server) as client:
        submit = client.post(
            "/api/v1/feedbacks",
            token=student.token,
            json={
                "userId": student.id,
                "source": "normal",
                "rating": 5,
                "content": "提醒很温和，微运动在宿舍也能做。",
            },
        )
        assert_status(submit, 201)
        feedback = resp_json(submit)
        assert isinstance(feedback, dict)
        feedback_id = feedback["id"]
        assert feedback["userId"] == student.id
        assert feedback["source"] == "normal"
        assert feedback["rating"] == 5
        assert feedback["content"] == "提醒很温和，微运动在宿舍也能做。"
        assert isinstance(feedback.get("createdAt"), str) and feedback["createdAt"]

        # rating 允许为 null。
        submit_no_rating = client.post(
            "/api/v1/feedbacks",
            token=student.token,
            json={
                "userId": student.id,
                "source": "normal",
                "rating": None,
                "content": "只填写文字反馈",
            },
        )
        assert_status(submit_no_rating, 201)
        no_rating = resp_json(submit_no_rating)
        assert no_rating["rating"] is None
        second_feedback_id = no_rating["id"]

        # 非法评分 / 空白内容 / 超长内容 / 缺少 source 返回 400。
        invalid_payloads = [
            {
                "userId": student.id,
                "source": "normal",
                "rating": 6,
                "content": "评分越界",
            },
            {
                "userId": student.id,
                "source": "normal",
                "rating": -1,
                "content": "评分越界",
            },
            {
                "userId": student.id,
                "source": "normal",
                "rating": 4,
                "content": "   ",
            },
            {
                "userId": student.id,
                "source": "normal",
                "rating": 4,
                "content": "a" * 1001,
            },
            {
                "userId": student.id,
                "rating": 4,
                "content": "缺少 source",
            },
        ]
        for payload in invalid_payloads:
            resp = client.post(
                "/api/v1/feedbacks",
                token=student.token,
                json=payload,
            )
            assert_status(resp, 400)

        # 学生查询自己的反馈列表。
        own_list = client.get(
            "/api/v1/feedbacks",
            token=student.token,
            params={"userId": student.id, "source": "normal"},
        )
        assert_status(own_list, 200)
        own_feedbacks = resp_json(own_list)
        assert isinstance(own_feedbacks, list)
        assert {item["id"] for item in own_feedbacks} == {
            feedback_id,
            second_feedback_id,
        }

        # 管理员查看反馈列表（不泄露密码字段）并删除反馈。
        admin_list_resp = client.get(
            "/api/v1/admin/feedbacks",
            token=admin_token,
        )
        assert_status(admin_list_resp, 200)
        admin_payload = resp_json(admin_list_resp)
        assert_no_password_fields(admin_payload)
        admin_feedbacks = extract_list(
            admin_payload,
            "feedbacks",
            "items",
            "data",
        )
        target = next(
            (item for item in admin_feedbacks if item.get("id") == feedback_id),
            None,
        )
        assert target is not None
        assert target["content"] == "提醒很温和，微运动在宿舍也能做。"
        assert target["rating"] == 5

        delete_resp = client.delete(
            f"/api/v1/admin/feedbacks/{feedback_id}",
            token=admin_token,
        )
        assert_status(delete_resp, 204)
        admin_after = resp_json(
            client.get("/api/v1/admin/feedbacks", token=admin_token)
        )
        admin_ids = {
            item.get("id")
            for item in extract_list(admin_after, "feedbacks", "items", "data")
        }
        assert feedback_id not in admin_ids
        own_after = resp_json(
            client.get(
                "/api/v1/feedbacks",
                token=student.token,
                params={"userId": student.id, "source": "normal"},
            )
        )
        assert feedback_id not in {item["id"] for item in own_after}

        # 学生调用管理反馈接口返回 403。
        assert_status(
            client.get("/api/v1/admin/feedbacks", token=student.token),
            403,
        )
