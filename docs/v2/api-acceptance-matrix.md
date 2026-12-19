# StudyWell（学憩）第二阶段 API 验收矩阵

> 文档状态：第二阶段真实接口实跑与集成复跑完成（应用里程碑 `ba5e1941531999099251abea70227626c629fa15`；测试分支 `051e92572ac85bacef5d104528639f7def920fe3`；真实 HTTP 用例 `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`；集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452`）：集成提交干净检出（不叠加外部测试文件）复跑 **52 passed, 0 failed, 0 skipped**（37 项 SQLite + 15 项真实 HTTP，`52 passed in 36.93s`）；里程碑组合环境复跑同为 52 passed（37.18s）。详见 [`docs/v2/test-report.md`](test-report.md)
>
> 适用版本：StudyWell（学憩）第二阶段全栈版（FastAPI + SQLite 临时库 + 登录/角色/管理端）
>
> 契约依据：[`docs/spec/data-and-api.md`](../spec/data-and-api.md)、[`SourceCode/db/schema.sql`](../../SourceCode/db/schema.sql)
>
> 相关文档：[`docs/v2/run-and-test-guide.md`](run-and-test-guide.md)

---

## 一、状态定义与回填规则

| 状态 | 含义 |
| :--- | :--- |
| **已通过** | 已按对应命令真实执行，保留完整输出或可复现证据，且所有断言通过（本表第二阶段条目已于 2026-12-19 在里程碑提交 `ba5e1941531999099251abea70227626c629fa15` 与集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452` 干净检出上实跑通过） |
| **未通过** | 真实执行后存在失败用例；失败用例与原始输出原样保留，不弱化断言、不使用 mock 绕过 |
| **跳过** | 当前检出缺少被测实现（如 `SourceCode/backend/app/main.py`）时由夹具显式跳过；跳过不计为通过，需在叠加实现的组合环境实跑 |
| **待实跑** | 尚未基于 `feat/v2-fullstack` 的明确提交执行真实服务与真实 SQLite 临时库验证（用于后续新增条目或集成版本复跑前状态） |

回填规则：

1. 第二阶段 HTTP 验收必须基于全栈实现分支 `feat/v2-fullstack` 的**明确 commit SHA**，在临时目录检出该提交并叠加本分支测试文件，使用真实 FastAPI 服务与真实 SQLite 临时库执行；不得以 mock、内存假数据或直接改实现代码的方式替代。
2. 未实际执行或执行未通过的条目**不得标记为「已通过」**；执行失败时保留失败用例、原始报错与复现步骤。
3. 本表 HTTP 接口路径以 [`docs/spec/data-and-api.md`](../spec/data-and-api.md) 第 3 节契约为基准；登录、角色、管理端接口路径与状态码（`401` / `403` / `404`）以 `feat/v2-fullstack` 明确提交的实际契约为准，并在回填时注明差异。
4. 第一节的独立 SQLite 验证只证明 `SourceCode/db/schema.sql` 的数据层约束与删除语义正确，**不等同于** HTTP 接口验收通过。
5. 第二阶段用例统一位于 `SourceCode/backend/tests/test_phase2_*.py`，共享支撑位于 `phase2_support.py`。每个用例通过真实 `uvicorn app.main:app` 子进程、独立临时 SQLite 文件、随机管理员凭据与随机 JWT 密钥执行真实 HTTP 请求；当前仅含第一阶段的检出因缺少 `SourceCode/backend/app/main.py` 而在夹具中显式跳过（输出为 `skipped`），**跳过不计为通过**。

---

## 二、第一阶段独立 SQLite 数据层验证记录（已执行）

验证方式：从仓库根定位并完整加载 `SourceCode/db/schema.sql` 到 pytest `tmp_path` 下的临时 SQLite 数据库，每个连接显式执行 `PRAGMA foreign_keys = ON`；测试不写入仓库文件，可重复运行。

| 编号 | 验收项 | 验证方法 / 对应 pytest 用例 | 预期结果 | 实际结果 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| S-01 | 完整加载 `schema.sql` 到临时 SQLite 并开启外键 | `conftest.py` 夹具；`test_schema_sqlite.py::test_schema_loaded_into_temp_database_with_foreign_keys_enabled` | 临时库文件位于 `tmp_path`；`PRAGMA foreign_keys = 1`；表数量为 7 | 通过 | **已通过** |
| S-02 | 7 张表全部建立且表名清单正确 | `test_schema_sqlite.py::test_all_seven_tables_created_with_exact_names`、`test_expected_indexes_created`、`test_nullable_columns_match_contract`、`test_unique_constraints_declared_in_schema` | 表名清单严格为 `user`、`user_setting`、`study_session`、`reminder_log`、`exercise_item`、`activity_record`、`user_feedback`；10 个索引与可空列、唯一约束声明符合契约 | 通过 | **已通过** |
| S-03 | CHECK / 枚举约束（`source`、`study_session.status`、`reminder_log.action`、`exercise_item.category`） | `test_constraints.py::test_source_accepts_demo_and_normal_across_tables`、`test_source_check_rejects_invalid_value_in_all_tables`、`test_study_session_status_check_accepts_contract_values_and_rejects_unknown`、`test_reminder_log_action_check_accepts_contract_values_and_rejects_unknown`、`test_exercise_item_category_enum_and_duration_checks` | 契约枚举值均可写入；非法枚举值被 `CHECK constraint failed` 拒绝 | 通过 | **已通过** |
| S-04 | 范围与数值 CHECK 约束 | `test_constraints.py::test_study_session_numeric_checks`、`test_reminder_log_round_and_attempt_must_be_positive`、`test_user_setting_defaults_match_contract`、`test_user_setting_rejects_out_of_range_values`、`test_user_setting_accepts_range_boundaries`、`test_activity_record_duration_must_be_non_negative`、`test_user_feedback_rating_and_content_checks` | 默认值符合契约；越界设置、非正轮次/次数、负数时长、非法评分被拒；边界值可写入 | 通过 | **已通过** |
| S-05 | 防重复唯一约束 | `test_constraints.py::test_reminder_unique_session_round_attempt_rejects_duplicate`、`test_activity_unique_reminder_rejects_duplicate` | 重复 `(session_id, round_no, attempt_no)` 被拒；重复 `activity_record.reminder_id` 被拒；同轮递增 `attempt_no`、不同轮次、不同会话以及不同 `reminder_id` 允许 | 通过 | **已通过** |
| S-06 | 外键约束与删除限制 | `test_constraints.py::test_foreign_key_constraints_reject_orphan_rows`、`test_delete_exercise_referenced_by_activity_is_restricted`；`test_schema_sqlite.py::test_foreign_key_actions_match_delete_semantics` | 孤儿行插入被 `FOREIGN KEY constraint failed` 拒绝；被活动记录引用的动作不可删除（`ON DELETE RESTRICT`）；各外键 `ON DELETE` 动作与契约一致 | 通过 | **已通过** |
| S-07 | 删除级联与置空语义、多条 NULL 唯一边界 | `test_delete_semantics.py::test_delete_session_cascades_reminders_and_nulls_activity_links`、`test_delete_reminder_nulls_activity_reminder_and_preserves_session`、`test_multiple_null_reminder_ids_do_not_trigger_unique_conflict` | 删除 `study_session` 后：会话 0 行、该会话 `reminder_log` 0 行、`activity_record` 保留且 `session_id` 与 `reminder_id` 均为 `NULL`、`PRAGMA foreign_key_check` 为空；删除单条 `reminder_log` 后活动记录 `reminder_id` 置 `NULL` 且 `session_id` 保留；多条 `reminder_id IS NULL` 不触发唯一冲突 | 通过 | **已通过** |
| S-08 | 统计口径 SQL 校验 | `test_stats_contract.py::test_delete_session_keeps_completed_count_and_removes_focus_skip_snooze`、`test_delete_reminder_keeps_completion_and_focus_stats`、`test_only_skipped_break_yields_zero_rate_not_null`、`test_stats_query_isolates_users_and_sources` | 删除会话后保留的完成记录仍计入 `completedBreakCount`，`focusSeconds` 与 `skip` / `snooze` 随删除移除，达标率重算；仅跳过时达标率为 `0.0`；分母为 0 时为 `null`；按用户与 `source` 隔离统计 | 通过 | **已通过** |

**实际执行证据（2026-12-19）：**

```text
第一阶段单独运行（feat/v2-tests 检出，缺少全栈 app/main.py）：
执行命令：python -m pytest SourceCode/backend/tests -q
运行环境：Windows / Python 3.14.2 / pytest 9.2.0 / httpx 0.29.0 / 标准库 sqlite3
完整输出：
...........................sssssssssssssss..........                     [100%]
37 passed, 15 skipped in 5.96s

第二阶段真实接口实跑（仓库外临时组合环境：应用 ba5e1941531999099251abea70227626c629fa15 + 本分支测试）：
执行命令：python -m pytest SourceCode/backend/tests -q
完整输出：
....................................................                     [100%]
52 passed in 37.18s

集成提交干净检出复跑（仓库外临时目录干净检出 23557467de65ad6f29cba9fcfa0b38d275774452，不叠加任何外部测试文件，直接使用提交内 tests 与 docs/v2）：
执行命令：python -m pytest SourceCode/backend/tests -q
完整输出：
....................................................                     [100%]
52 passed in 36.93s
```

> 说明：仅在 `feat/v2-tests` 分支检出时，15 项第二阶段真实 HTTP 用例因缺少 `SourceCode/backend/app/main.py` 被显式跳过，不计为通过；在叠加应用提交 `ba5e1941531999099251abea70227626c629fa15` 的临时组合环境及集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452` 干净检出中，37 项 SQLite 与 15 项真实 HTTP 共 52 项全部实际执行并通过（0 失败 0 跳过）。首轮实跑曾有 1 项测试假设修正（`demo/reseed` 对普通学生正常模式设置的保留），详见 [`docs/v2/test-report.md`](test-report.md) §1.2 的契约条款与实测前后值。

---

## 三、第二阶段真实接口验收矩阵（HTTP，已实跑）

### 3.1 已对齐的接口与运行约定（用于真实接口验证）

- **启动与入口**：工作目录 `SourceCode/backend`；ASGI 入口 `app.main:app`；工厂函数 `app.main:create_app(db_path: str | None = None, frontend_dist: str | None = None)`；启动命令 `uvicorn app.main:app --host 127.0.0.1 --port 8000` 或 `python run.py`；`STUDYWELL_PORT` 可覆盖端口；辅助脚本 `SourceCode/start_local.ps1`、`SourceCode/start_local.sh`。同源前端位于 `http://127.0.0.1:8000/studywell/`（`/` 跳转 `/studywell/`），API 前缀 `/api/v1/...`，健康检查 `GET /api/v1/health`。
- **依赖与临时 SQLite**：`SourceCode/backend/requirements.txt` 包含 `fastapi`、`uvicorn[standard]`、`PyJWT`、`bcrypt`、`httpx`、`pytest`；Python 3.10+。测试通过环境变量 `STUDYWELL_DB_PATH` 指向临时目录 SQLite 文件（默认值 `SourceCode/backend/data/studywell.db` 已 gitignore），可选 `STUDYWELL_FRONTEND_DIST`；`init_db(db_path)` 幂等执行 `SourceCode/db/schema.sql` 与 v2 迁移（`user` 增加 `username`、`password_hash`、`role`、`is_active`），每条 SQLite 连接开启 `PRAGMA foreign_keys = ON`。
- **认证与身份**：bcrypt + PyJWT HS256，签名密钥 `STUDYWELL_JWT_SECRET`（重启测试传入同一密钥；未设置时随机）；支持 `Authorization: Bearer <token>` 与 HttpOnly Cookie `studywell_token`。认证接口：`POST /api/v1/auth/register`（`username`、`password` >= 6、可选 `displayName`；重名 `409`；创建 `role=student`、`isActive=true`，返回 `201 {"user": {...}, "token": "..."}` 并写 Cookie）、`POST /api/v1/auth/login`（错密 `401`、禁用 `403`，成功 `200` 并写 Cookie）、`POST /api/v1/auth/logout`（`200 {"ok": true}` 清 Cookie）、`GET /api/v1/auth/me`（已登录 `200 {"authenticated": true, "user": {...}}`、游客 `200 {"authenticated": false, "user": null}`、禁用账号 `403`）。身份边界：游客仅可访问 `demo-user`、`normal-user` 或 `guest-*`，访问已注册用户数据 `401`；学生仅可访问自己 `userId`，跨用户/越权 `403`，禁用后旧 Token 立即 `403`；管理员由环境变量 `STUDYWELL_ADMIN_USERNAME` + `STUDYWELL_ADMIN_PASSWORD` 启动自动幂等创建，或 `python -m app.cli init-admin`、`app.db.ensure_admin_user(db_path, username, password)`，无任何硬编码真实凭据。
- **管理接口**：`GET /api/v1/admin/users`（不返回 `password_hash`）、`PATCH /api/v1/admin/users/{userId}/status`（`{"isActive": true|false}`，管理员不能禁用自己返回 `400`）、`POST /api/v1/admin/exercises`、`PATCH /api/v1/admin/exercises/{id}`、`DELETE /api/v1/admin/exercises/{id}`（被历史活动引用删除返回 `409`）、`GET /api/v1/admin/feedbacks`、`DELETE /api/v1/admin/feedbacks/{id}`。未认证/无效 Token 调管理接口 `401`；已登录学生或已禁用账号调管理接口 `403`。
- **核心业务接口**：沿用 [`docs/spec/data-and-api.md`](../spec/data-and-api.md)：设置 `GET/PUT /api/v1/users/{userId}/setting`；动作库 `GET /api/v1/exercises`；会话 `GET/POST /api/v1/sessions`、`PATCH/DELETE /api/v1/sessions/{id}`（`POST` 按 `id` 幂等、非法状态流转 `409`、`DELETE` `204` 级联删提醒并同时置空活动记录 `sessionId`/`reminderId`）；提醒 `GET/POST /api/v1/reminders`、`DELETE /api/v1/reminders/{id}`（`POST` 按 `(sessionId, roundNo, attemptNo)` 幂等、`DELETE` `204` 并置空关联 `activity_record.reminderId`）；活动 `GET/POST /api/v1/activities`、`PATCH/DELETE /api/v1/activities/{id}`（`POST` 按 `id` 或非空 `reminderId` 防重幂等）；统计 `GET /api/v1/stats/daily`；反馈 `GET/POST /api/v1/feedbacks`；重置 `POST /api/v1/users/{userId}/data/reset`（`demo+reseed`、`demo+clear`、`normal+clear`，`demo`/`normal` 隔离，清空后重启仍为空不回填）。
- **真实接口执行方式**：`SourceCode/backend/tests/phase2_support.py` 自动定位 `SourceCode/backend/app/main.py`、启动真实 `uvicorn app.main:app` 子进程，并为每个用例创建独立临时 SQLite 文件、随机管理员凭据、随机 JWT 密钥与临时前端 dist 夹具；测试只通过真实 HTTP 访问服务，不使用 mock；失败信息与服务日志经脱敏处理后输出。

### 3.2 HTTP 验收矩阵

> 以下条目均已基于应用里程碑提交 `ba5e1941531999099251abea70227626c629fa15` 与测试分支提交 `051e92572ac85bacef5d104528639f7def920fe3`（真实 HTTP 用例提交 `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`）在仓库外临时组合环境真实执行，并在集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452` 的干净检出（不叠加外部测试文件）中完整复跑通过；M-01 ~ M-12 对应 15 项 pytest 用例全部通过，完整输出与环境见 [`docs/v2/test-report.md`](test-report.md)。

| 编号 | 验收项 | 接口 / 方法（以 `feat/v2-fullstack` 实际契约为准） | 验收步骤 | 预期结果 | 对应 pytest 用例 | 证据 / 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| M-01 | 游客访问与定位 | `GET /`、`GET /studywell/`、`GET /api/v1/health`、`GET /api/v1/auth/me`；游客 userId 的会话/设置/统计/反馈接口；`GET /api/v1/admin/users`、`GET /api/v1/admin/feedbacks` | 1. 未登录访问 `/` 与 `/studywell/`，检查健康检查；2. 未登录调用 `/auth/me`；3. 分别以 `demo-user`、`normal-user`、`guest-*` 与已注册学生 `userId` 查询会话/设置/统计/反馈；4. 游客在 `demo-user` 创建演示会话；5. 未登录与无效 Token 调用管理接口 | `/` 重定向到 `/studywell/`；前端入口返回 `200`；健康检查 `200`；游客 `/auth/me` 返回 `{"authenticated": false, "user": null}`；游客可访问游客 userId（含 demo-user 演示写入），访问已注册用户数据返回 `401`；未登录/无效 Token 调管理接口返回 `401` | `test_phase2_auth_and_guest.py::test_health_and_guest_frontend_entry`、`test_guest_identity_and_access_boundaries` | **已通过**（实跑：health 200、`/`→`/studywell/`、临时 dist 200、游客/已注册 401 与游客演示写入符合） |
| M-02 | 用户设置读写与边界校验 | `GET /api/v1/users/{userId}/setting`；`PUT /api/v1/users/{userId}/setting` | 1. 新学生首次 `GET` 获取默认设置，游客读取 `demo-user` 默认设置；2. `PUT` 提交合法六字段并再次 `GET`；3. 分别提交越界值（`normalFocusMinutes` 0/181、`normalSnoozeMinutes` 0/61、`demoFocusSeconds` 0/601、`demoSnoozeSeconds` 0/301）与缺字段；4. 再次 `GET` 确认未变化 | 首次 `GET` 返回默认值（45/5/10/5/true/true）；合法更新返回 `200`、刷新 `updatedAt`；越界或缺字段返回 `400` 且数据未变化 | `test_phase2_business_flows.py::test_user_setting_defaults_update_and_validation` | **已通过**（实跑：默认值、合法更新、9 组非法入参 400 且未改动） |
| M-03 | 动作库查询与内置动作 | `GET /api/v1/exercises` | 1. 查询动作库并核对 6 条内置动作 ID 与字段（`steps` 数组、枚举、时长）；2. 执行重置/清空后再次核对 | 返回 `200` 与 `ExerciseItem[]`，6 条内置动作齐全且 `isBuiltIn=true`；重置/清空不影响动作库 | `test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **已通过**（实跑：初始 6 条内置动作字段正确，重置/清空后保持） |
| M-04 | 不同学生数据隔离 | `POST /api/v1/auth/register`；`/api/v1/sessions`、`/api/v1/reminders`、`/api/v1/activities`、`/api/v1/stats/daily`、`/api/v1/users/{userId}/setting`、`/api/v1/feedbacks` 的读写接口 | 1. 注册并登录学生 A、B；2. A 写入 `normal` 与 `demo` 会话、提醒、活动记录并查询统计；3. B 写入自己的数据并查询；4. A/B 互相尝试读取、修改、删除对方资源；5. 核对 `PATCH`/`DELETE` 响应与数据未变化 | 每个学生只能看到自己的数据；`userId` 与 `source` 统计/列表互不混算；跨用户与越权请求返回 `403` 且无数据改动；未登录访问已注册用户数据返回 `401` | `test_phase2_auth_and_guest.py::test_student_cross_user_access_and_data_isolation` | **已通过**（实跑：A/B 双向跨用户读写均 403，normal/demo 统计隔离） |
| M-05 | 学生不能调用管理接口 | `GET /api/v1/admin/users`、`GET /api/v1/admin/feedbacks`、`PATCH /api/v1/admin/users/{userId}/status`、`POST /api/v1/admin/exercises`、`DELETE /api/v1/admin/feedbacks/{id}` | 1. 学生登录取得 Token；2. 依次请求管理接口；3. 校验响应与管理数据是否被修改 | 学生访问管理接口返回 `403`；未登录或无效 Token 返回 `401`；不泄露管理数据、不产生修改 | `test_phase2_auth_and_guest.py::test_student_cannot_call_admin_endpoints` | **已通过**（实跑：学生 403、未登录/无效 Token 401，管理数据无改动） |
| M-06 | 管理员动作（用户/动作库/反馈）与反馈流程 | `POST /api/v1/auth/login`（管理员）；`GET /api/v1/admin/users`、`PATCH /api/v1/admin/users/{userId}/status`、`POST/PATCH/DELETE /api/v1/admin/exercises`、`GET/DELETE /api/v1/admin/feedbacks`、`POST/GET /api/v1/feedbacks` | 1. 管理员登录，查看用户列表（不返回密码哈希），禁用/启用学生并验证旧 Token 立即 `403`、管理员不能禁用自己 `400`；2. 管理员新增/编辑/删除自定义动作，被活动引用的动作删除返回 `409`；3. 学生提交反馈（评分 1~5 或 `null`、内容必填/空白/超长校验），管理员查看并删除反馈；4. 核对数据持久化 | 管理接口按契约成功返回且不泄露 `password_hash`；禁用后旧 Token 与登录均 `403`，重新启用恢复；管理员自禁用 `400`；被引用动作删除 `409`；反馈非法入参返回 `400`，管理员可查看/删除；学生调管理反馈接口 `403` | `test_phase2_auth_and_guest.py::test_admin_manage_users_status_and_self_disable`、`test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_feedback_submit_validation_and_admin_management` | **已通过**（实跑：用户状态/禁用旧 Token 403/自禁用 400、动作库 CRUD 与引用 409、反馈校验与管理、无密码哈希泄露） |
| M-07 | 专注计时与提醒流程（`accept` / `snooze` / `skip`） | `POST /api/v1/sessions`、`PATCH /api/v1/sessions/{id}`；`POST/GET /api/v1/reminders`；`POST /api/v1/activities`；`GET /api/v1/stats/daily` | 1. 学生创建 `normal` 会话并依次 `paused` → `running` → `completed`，另建会话手工 `ended`，测试终态非法流转；2. 提醒第 1 轮第 1 次 `accept`、同轮 `snooze` 第 2 次、另一轮 `skip`；3. `accept` 后创建活动记录；4. 查询列表、UTC+8 日期过滤与每日统计（含默认最近 7 天与 `source` 隔离） | 状态流转符合契约，非法流转返回 `409`；`skip` 不生成活动记录；`snooze` 同轮 `attemptNo` 递增；UTC+8 自然日连续返回；`focusSeconds` 计入 `completed`/`ended`，`skip` 计入分母、`snooze` 不计入分母；分母为 0 时 `breakCompletionRate` 为 `null` | `test_phase2_business_flows.py::test_focus_reminder_activity_flow_and_daily_stats` | **已通过**（实跑：状态流转/409、accept/snooze/skip、3 日 UTC+8 统计 720/1/1/1/0.5、默认 7 天与 demo 隔离） |
| M-08 | 重复提交幂等防重复 | `POST /api/v1/sessions`；`POST /api/v1/reminders`；`POST /api/v1/activities` | 1. 同一会话 ID 重复提交；2. 同一 `(sessionId, roundNo, attemptNo)` 换新 ID 重复提交提醒；3. 同一活动 ID 与同一非空 `reminderId` 换新 ID 重复提交活动；4. 查询列表计数 | 首次创建返回 `201`；重复提交返回 `200` 与已存在记录（返回原 `id`），不新增第二条、不重复计数 | `test_phase2_business_flows.py::test_duplicate_submissions_are_idempotent` | **已通过**（实跑：三类重复提交均 200 返回原记录，列表计数不变） |
| M-09 | 修改 / 删除纠错后统计重算 | `PATCH/DELETE /api/v1/activities/{id}`；`DELETE /api/v1/reminders/{id}`；`DELETE /api/v1/sessions/{id}`；`GET /api/v1/stats/daily` | 1. `PATCH` 活动记录仅改 `exerciseId`（自动带出标题）、`completedAt` 置 `null` 后恢复、非法 `durationSeconds` 与完成时间早于开始时间；2. 删除单条提醒后查询活动记录与统计；3. 删除会话后查询会话、提醒、活动记录与统计；4. 删除活动记录并测试不存在资源重复删除 | `PATCH` 非法参数 `400` 且原数据不变；`exerciseId` 变更自动同步 `exerciseTitle`；`completedAt` 置 `null` 后完成次数减少、仅 skip 时分母为 0 达标率 `0.0`；删除提醒后活动记录保留、`reminderId=null`、`sessionId` 保留；删除会话后提醒级联删除、活动记录保留且 `sessionId`/`reminderId` 均为 `null`、完成计数保留、focus/skip/snooze 移除、达标率重算；`DELETE` 返回 `204` 且幂等；分母为 0 时达标率 `null` | `test_phase2_corrections_stats.py::test_patch_activity_validation_and_auto_title`、`test_delete_session_reminder_activity_recomputes_stats_and_nulls_links` | **已通过**（实跑：自动标题、completedAt null 重算、删提醒/会话/活动置空级联与幂等 204 均符合） |
| M-10 | 清空 / 重置示例与正常数据隔离 | `POST /api/v1/users/{userId}/data/reset`（`source=demo\|normal`，`action=reseed\|clear`） | 1. 游客 `demo-user` 执行 `demo+clear` 与 `demo+reseed`，核对示例数量（10 会话 / 11 提醒 / 6 活动）、设置默认值与近 7 天统计基准（6/9），并确认 `normal-user` 正常数据不受影响；2. 学生 A 在同一用户下验证 `demo+clear`、`demo+reseed`、`normal+clear` 对另一来源数据、设置与空态的影响；3. 提交非法组合；4. 学生 B 越权重置 A 返回 `403`；5. 查询动作库 | `demo/reseed` 仅重建该用户 `demo` 示例数据并恢复默认设置，`normal` 不变；`demo/clear` 仅清空 `demo` 且设置保持；`normal/clear` 仅清空 `normal` 且 `demo` 保留、设置保持；非法组合 `400` 无改动；成功返回 `{ok, source, action}`；内置动作库不受影响 | `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **已通过**（实跑：`demo-user` 10/11/6 与全部默认设置、`demo+clear` 保持设置、普通学生 demo 字段/开关恢复且正常 focus/snooze 保留、normal 隔离、非法 400、越权 403；首轮测试假设修正后复跑通过） |
| M-11 | 服务重启后 SQLite 持久化 | 启动/停止 `uvicorn app.main:app` 子进程；`POST /api/v1/auth/login`、`GET /api/v1/auth/me`；`/api/v1/sessions`、`/api/v1/reminders`、`/api/v1/activities`、`/api/v1/feedbacks`、`/api/v1/stats/daily`、`/api/v1/users/{userId}/setting`；`/api/v1/admin/users` | 1. 使用临时 SQLite 文件与固定 `STUDYWELL_JWT_SECRET`、随机管理员环境变量启动服务；2. 写入设置、会话、提醒、活动、反馈，并执行 `demo+clear` 制造空态；3. 停止进程并用同一 SQLite 文件与同一 JWT 密钥重启；4. 验证旧 Token、重新登录、管理员登录、全部数据与统计、`demo` 空态，以及重启后第二个学生旧 Token/重登录跨用户 403 与独立游客 401 | 重启后旧 Token 仍有效、重新登录成功、管理员可用；设置/会话/提醒/活动/反馈（含关联 ID 与时间）及统计结果与重启前一致；清空后的 `demo` 数据保持为空不自动回填；重启后第二个学生与独立游客不能读写他人记录（403/401） | `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state` | **已通过**（实跑：同库同密钥重启后旧 Token/重登录/管理员/数据/统计保持，demo 空态不回填，第二个学生 403 与独立游客 401 均符合） |
| M-12 | 注册 / 登录 / 登出 / 凭据方式 | `POST /api/v1/auth/register`、`POST /api/v1/auth/login`、`GET /api/v1/auth/me`、`POST /api/v1/auth/logout` | 1. 注册新学生（校验返回 `user`/`token`、角色、`isActive`、不返回密码字段、写 HttpOnly Cookie `studywell_token`）；2. 校验重名 `409`、密码过短被拒、错密 `401`；3. 分别用 Cookie 与 Bearer Token 访问 `/auth/me`；4. 登出确认 Cookie 清除且 `/auth/me` 回到游客态；5. 重新登录 | 注册 `201`、重名 `409`、错密 `401`、登录 `200`；Cookie 带 `HttpOnly` 并在登出后清除；Bearer 与 Cookie 均可认证；`/auth/me` 在登录/游客状态返回符合契约的结构 | `test_phase2_auth_and_guest.py::test_register_login_me_logout_and_duplicate` | **已通过**（实跑：注册 201/Cookie HttpOnly/重名 409/短密码拒绝/错密 401/登出清 Cookie/Bearer+Cookie `/auth/me`） |

---

## 四、第二阶段回填记录（执行后填写）

| 回填项 | 内容 | 状态 |
| :--- | :--- | :--- |
| 接口与运行对齐约定 | 已按全栈实现约定的入口、临时库环境变量、认证方式、角色与管理端路径编写并实跑用例（见 3.1） | 已对齐并实跑 |
| 全栈实现分支与提交 SHA | 应用里程碑：`feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15`；测试分支提交：`feat/v2-tests` @ `051e92572ac85bacef5d104528639f7def920fe3`；真实 HTTP 用例提交：`feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`；集成提交：`feat/v2-fullstack` @ `23557467de65ad6f29cba9fcfa0b38d275774452` | 已回填 |
| 实跑日期与执行环境 | 2026-12-19；Windows；Python 3.14.2；pytest 9.2.0；httpx 0.29.0；FastAPI 0.168.3；uvicorn 0.58.0；PyJWT 2.15.1；bcrypt 5.1.0；SQLite 临时文件 | 已回填 |
| 执行命令与完整输出 | 集成提交干净检出（不叠加外部测试文件）命令：`python -m pytest SourceCode/backend/tests -q`；完整输出：`.................................................... [100%]`、`52 passed in 36.93s`（0 failed, 0 skipped）；里程碑组合环境输出：`52 passed in 37.18s` | 已回填 |
| 用例映射与通过 / 失败统计 | M-01 ~ M-12 对应 15 项真实 HTTP 用例全部通过；第一阶段 37 项 SQLite 用例全部通过；合计 52 passed / 0 failed / 0 skipped（集成干净复跑与里程碑组合复跑一致） | 已回填 |
| 缺陷与偏差记录 | 无遗留实现缺陷；首轮 1 项测试假设修正（普通学生 `demo+reseed` 保留非默认 normal focus/snooze，`demo-user` 恢复全部默认设置；契约条款与实测前后值见 test-report §1.2）；无失败现场需要保留 | 已回填 |
| 未验证项 | 真实前端生产构建的完整浏览器交互不在本轮 pytest 范围（M-01 使用临时前端 dist 夹具验证同源入口与 `/` 重定向；静态原型检查见第一轮测试说明）；若后续应用或集成提交再有代码变更，需按 test-report §3.1 复跑全套 | 说明保留 |

> 已在集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452` 干净检出上完成全套复跑；若后续代码再有变更，需按同一命令复跑并更新本表，若失败保留失败用例与脱敏后的现场信息，不弱化断言、不使用 mock 绕过。
