# StudyWell（学憩）第二阶段 API 验收矩阵

> 文档状态：第二阶段第一次返工（测试断言修正、回归补充与文档修正阶段，尚未最终通过）。应用里程碑 `ba5e1941531999099251abea70227626c629fa15`；测试分支基线 `060a414e1d6da14b7e22380d37a858d102284760`；真实 HTTP 用例提交 `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`；当前集成基线 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`。更新后共 54 项测试（37 SQLite + 17 真实 HTTP）：SQLite 子集在新环境仅装测试依赖实跑 **37 passed**；基线 9ba75686 临时组合跑更新后测试为 **52 passed / 2 failed / 0 skipped**（失败均指向普通学生 demo 重置共用偏好缺陷，待新修复集成提交后干净检出复跑并回填最终计数，新集成 SHA 待提供）。详见 [`docs/v2/test-report.md`](test-report.md)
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
| **已通过** | 已按对应命令真实执行，保留完整输出或可复现证据，且所有断言通过（标注“返工更新前”的历史结果不得作为返工后最终验收结论） |
| **未通过** | 真实执行后存在失败用例；失败用例与原始输出原样保留，不弱化断言、不使用 mock 绕过 |
| **跳过** | 当前检出缺少被测实现（如 `SourceCode/backend/app/main.py`）时由夹具显式跳过；跳过不计为通过，需在叠加实现的组合环境实跑 |
| **待实跑** | 尚未基于 `feat/v2-fullstack` 的明确提交执行真实服务与真实 SQLite 临时库验证（用于后续新增条目或集成版本复跑前状态） |

回填规则：

1. 第二阶段最终验收必须基于 `feat/v2-fullstack` 的**最新集成提交明确 commit SHA**，在仓库外临时目录干净检出该提交，**不叠加任何外部测试文件**，直接使用提交内 `SourceCode/backend/tests/` 与 `docs/v2/`，使用真实 FastAPI 服务与真实 SQLite 临时库执行；临时组合叠加测试仅用于修复前的基线差异定位，不得作为最终验收结果。
2. 未实际执行或执行未通过的条目**不得标记为「已通过」**；执行失败时保留失败用例、原始报错与复现步骤。
3. 本表 HTTP 接口路径以 [`docs/spec/data-and-api.md`](../spec/data-and-api.md) 第 3 节契约为基准；登录、角色、管理端接口路径与状态码（`401` / `403` / `404`）以 `feat/v2-fullstack` 明确提交的实际契约为准，并在回填时注明差异。
4. 第一节的独立 SQLite 验证只证明 `SourceCode/db/schema.sql` 的数据层约束与删除语义正确，**不等同于** HTTP 接口验收通过。
5. 第二阶段用例统一位于 `SourceCode/backend/tests/test_phase2_*.py`，共享支撑位于 `phase2_support.py`。每个用例通过真实 `uvicorn app.main:app` 子进程、独立临时 SQLite 文件、随机管理员凭据与随机 JWT 密钥执行真实 HTTP 请求；当前仅含第一阶段的检出因缺少 `SourceCode/backend/app/main.py` 而在夹具中显式跳过（输出为 `skipped`），**跳过不计为通过**。仅安装测试依赖时可运行第一阶段 SQLite 子集，完整套件需同时安装 `SourceCode/backend/requirements.txt`（详见运行测试指南第 4 节）。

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
返工阶段 SQLite 子集新环境验证（仅安装 SourceCode/backend/tests/requirements-test.txt，未安装 fastapi/uvicorn）：
执行命令：python -m pytest SourceCode/backend/tests/test_schema_sqlite.py SourceCode/backend/tests/test_constraints.py SourceCode/backend/tests/test_delete_semantics.py SourceCode/backend/tests/test_stats_contract.py -q
完整输出：
.....................................                                    [100%]
37 passed in 5.29s

返工基线差异验证（仓库外临时组合：干净检出旧集成 9ba75686bf3b857d9dbdabafc517cf3271ad26ca 后仅临时叠加更新后的 tests 目录，不修改实现；仅用于定位回归有效性，不是最终验收）：
执行命令：python -m pytest SourceCode/backend/tests -q
结果：2 failed, 52 passed in 43.11s（0 skipped；共 54 项）
失败用例：
- test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation
- test_phase2_reset_persistence.py::test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences
失败断言均为普通学生 demo+reseed 后 reminderEnabled 应为 False、实际为 True（旧集成缺陷④）；demo-user 恢复全部默认设置与普通学生 normalFocusMinutes/normalSnoozeMinutes=25/3 保留断言通过。

历史基线记录（返工更新前旧测试）：
- 23557467de65ad6f29cba9fcfa0b38d275774452 干净检出：52 passed in 36.93s
- 9ba75686bf3b857d9dbdabafc517cf3271ad26ca 干净检出：52 passed in 37.56s
```

> 说明：返工后测试总数变为 54 项（37 项第一阶段 SQLite + 17 项第二阶段真实 HTTP，其中新增 2 项回归）；旧基线 9ba75686 上 2 项失败对应当前待修复缺陷④，因此**不得**再引用旧的 52 passed 作为返工后最终验收结论。SQLite 子集在新环境仅装测试依赖即可独立通过 37 项；完整套件需同时安装应用依赖。首轮实跑 51 passed/1 failed → 修正测试假设并补充断言 → 52 passed 的历史与本次进一步修正共用偏好语义的说明见 [`docs/v2/test-report.md`](test-report.md) §1.2。

---

## 三、第二阶段真实接口验收矩阵（HTTP，返工更新待最终集成复跑）

### 3.1 已对齐的接口与运行约定（用于真实接口验证）

- **启动与入口**：工作目录 `SourceCode/backend`；ASGI 入口 `app.main:app`；工厂函数 `app.main:create_app(db_path: str | None = None, frontend_dist: str | None = None)`；启动命令 `uvicorn app.main:app --host 127.0.0.1 --port 8000` 或 `python run.py`；`STUDYWELL_PORT` 可覆盖端口；辅助脚本 `SourceCode/start_local.ps1`、`SourceCode/start_local.sh`。同源前端位于 `http://127.0.0.1:8000/studywell/`（`/` 跳转 `/studywell/`），API 前缀 `/api/v1/...`，健康检查 `GET /api/v1/health`。
- **依赖与临时 SQLite**：`SourceCode/backend/requirements.txt` 包含 `fastapi`、`uvicorn[standard]`、`PyJWT`、`bcrypt`、`httpx`、`pytest`；Python 3.10+。测试通过环境变量 `STUDYWELL_DB_PATH` 指向临时目录 SQLite 文件（默认值 `SourceCode/backend/data/studywell.db` 已 gitignore），可选 `STUDYWELL_FRONTEND_DIST`；`init_db(db_path)` 幂等执行 `SourceCode/db/schema.sql` 与 v2 迁移（`user` 增加 `username`、`password_hash`、`role`、`is_active`），每条 SQLite 连接开启 `PRAGMA foreign_keys = ON`。
- **认证与身份**：bcrypt + PyJWT HS256，签名密钥 `STUDYWELL_JWT_SECRET`（重启测试传入同一密钥；未设置时随机）；支持 `Authorization: Bearer <token>` 与 HttpOnly Cookie `studywell_token`。认证接口：`POST /api/v1/auth/register`（`username`、`password` >= 6、可选 `displayName`；重名 `409`；创建 `role=student`、`isActive=true`，返回 `201 {"user": {...}, "token": "..."}` 并写 Cookie）、`POST /api/v1/auth/login`（错密 `401`、禁用 `403`，成功 `200` 并写 Cookie）、`POST /api/v1/auth/logout`（`200 {"ok": true}` 清 Cookie）、`GET /api/v1/auth/me`（已登录 `200 {"authenticated": true, "user": {...}}`、游客 `200 {"authenticated": false, "user": null}`、禁用账号 `403`）。身份边界：游客仅可访问 `demo-user`、`normal-user` 或 `guest-*`，访问已注册用户数据 `401`；学生仅可访问自己 `userId`，跨用户/越权 `403`，禁用后旧 Token 立即 `403`；管理员由环境变量 `STUDYWELL_ADMIN_USERNAME` + `STUDYWELL_ADMIN_PASSWORD` 启动自动幂等创建，或 `python -m app.cli init-admin`、`app.db.ensure_admin_user(db_path, username, password)`，无任何硬编码真实凭据。
- **管理接口**：`GET /api/v1/admin/users`（不返回 `password_hash`）、`PATCH /api/v1/admin/users/{userId}/status`（`{"isActive": true|false}`，管理员不能禁用自己返回 `400`）、`POST /api/v1/admin/exercises`、`PATCH /api/v1/admin/exercises/{id}`、`DELETE /api/v1/admin/exercises/{id}`（被历史活动引用删除返回 `409`）、`GET /api/v1/admin/feedbacks`、`DELETE /api/v1/admin/feedbacks/{id}`。未认证/无效 Token 调管理接口 `401`；已登录学生或已禁用账号调管理接口 `403`。
- **核心业务接口**：沿用 [`docs/spec/data-and-api.md`](../spec/data-and-api.md)：设置 `GET/PUT /api/v1/users/{userId}/setting`；动作库 `GET /api/v1/exercises`；会话 `GET/POST /api/v1/sessions`、`PATCH/DELETE /api/v1/sessions/{id}`（`POST` 按 `id` 幂等、非法状态流转 `409`、`DELETE` `204` 级联删提醒并同时置空活动记录 `sessionId`/`reminderId`）；提醒 `GET/POST /api/v1/reminders`、`DELETE /api/v1/reminders/{id}`（`POST` 按 `(sessionId, roundNo, attemptNo)` 幂等、`DELETE` `204` 并置空关联 `activity_record.reminderId`）；活动 `GET/POST /api/v1/activities`、`PATCH/DELETE /api/v1/activities/{id}`（`POST` 按 `id` 或非空 `reminderId` 防重幂等）；统计 `GET /api/v1/stats/daily`；反馈 `GET/POST /api/v1/feedbacks`；重置 `POST /api/v1/users/{userId}/data/reset`（`demo+reseed`、`demo+clear`、`normal+clear`，`demo`/`normal` 隔离，清空后重启仍为空不回填）。
- **真实接口执行方式**：`SourceCode/backend/tests/phase2_support.py` 自动定位 `SourceCode/backend/app/main.py`、启动真实 `uvicorn app.main:app` 子进程，并为每个用例创建独立临时 SQLite 文件、随机管理员凭据、随机 JWT 密钥与临时前端 dist 夹具；测试只通过真实 HTTP 访问服务，不使用 mock；失败信息与服务日志经脱敏处理后输出。

### 3.2 HTTP 验收矩阵

> 以下条目基于应用里程碑 `ba5e1941531999099251abea70227626c629fa15`、历史集成 `23557467de65ad6f29cba9fcfa0b38d275774452` 与旧测试集完成过实跑；返工后测试在旧集成基线 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca` 临时组合验证中 **52 passed / 2 failed / 0 skipped**（缺陷④：普通学生 demo 重置共用偏好断言失败，详见 M-10 与 test-report）。未受影响的条目在基线 9ba75686 上仍通过；受影响的 M-10 状态为未通过，M-11 API 回归通过但浏览器路径待独立验收；待新实现修复集成提交（SHA 待提供）后按干净检出复跑并回填最终通过状态；完整输出与环境见 [`docs/v2/test-report.md`](test-report.md)。

| 编号 | 验收项 | 接口 / 方法（以 `feat/v2-fullstack` 实际契约为准） | 验收步骤 | 预期结果 | 对应 pytest 用例 | 证据 / 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| M-01 | 游客访问与定位 | `GET /`、`GET /studywell/`、`GET /api/v1/health`、`GET /api/v1/auth/me`；游客 userId 的会话/设置/统计/反馈接口；`GET /api/v1/admin/users`、`GET /api/v1/admin/feedbacks` | 1. 未登录访问 `/` 与 `/studywell/`，检查健康检查；2. 未登录调用 `/auth/me`；3. 分别以 `demo-user`、`normal-user`、`guest-*` 与已注册学生 `userId` 查询会话/设置/统计/反馈；4. 游客在 `demo-user` 创建演示会话；5. 未登录与无效 Token 调用管理接口 | `/` 重定向到 `/studywell/`；前端入口返回 `200`；健康检查 `200`；游客 `/auth/me` 返回 `{"authenticated": false, "user": null}`；游客可访问游客 userId（含 demo-user 演示写入），访问已注册用户数据返回 `401`；未登录/无效 Token 调管理接口返回 `401` | `test_phase2_auth_and_guest.py::test_health_and_guest_frontend_entry`、`test_guest_identity_and_access_boundaries` | **已通过（API 层，基线 9ba75686）**（health 200、`/`→`/studywell/`、临时 dist 200、游客/已注册 401 与游客演示写入符合）。**边界**：⑤ 后端模式刷新阻断 health 时静态/后端入口区分、失败提示可重试不伪成功、静态独立运行属浏览器/前端路径，见 3.3，不能以本 API 用例结果宣称通过 |
| M-02 | 用户设置读写与边界校验 | `GET /api/v1/users/{userId}/setting`；`PUT /api/v1/users/{userId}/setting` | 1. 新学生首次 `GET` 获取默认设置，游客读取 `demo-user` 默认设置；2. `PUT` 提交合法六字段并再次 `GET`；3. 分别提交越界值（`normalFocusMinutes` 0/181、`normalSnoozeMinutes` 0/61、`demoFocusSeconds` 0/601、`demoSnoozeSeconds` 0/301）与缺字段；4. 再次 `GET` 确认未变化 | 首次 `GET` 返回默认值（45/5/10/5/true/true）；合法更新返回 `200`、刷新 `updatedAt`；越界或缺字段返回 `400` 且数据未变化 | `test_phase2_business_flows.py::test_user_setting_defaults_update_and_validation` | **已通过**（实跑：默认值、合法更新、9 组非法入参 400 且未改动） |
| M-03 | 动作库查询与内置动作 | `GET /api/v1/exercises` | 1. 查询动作库并核对 6 条内置动作 ID 与字段（`steps` 数组、枚举、时长）；2. 执行重置/清空后再次核对 | 返回 `200` 与 `ExerciseItem[]`，6 条内置动作齐全且 `isBuiltIn=true`；重置/清空不影响动作库 | `test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **已通过**（实跑：初始 6 条内置动作字段正确，重置/清空后保持） |
| M-04 | 不同学生数据隔离 | `POST /api/v1/auth/register`；`/api/v1/sessions`、`/api/v1/reminders`、`/api/v1/activities`、`/api/v1/stats/daily`、`/api/v1/users/{userId}/setting`、`/api/v1/feedbacks` 的读写接口 | 1. 注册并登录学生 A、B；2. A 写入 `normal` 与 `demo` 会话、提醒、活动记录并查询统计；3. B 写入自己的数据并查询；4. A/B 互相尝试读取、修改、删除对方资源；5. 核对 `PATCH`/`DELETE` 响应与数据未变化 | 每个学生只能看到自己的数据；`userId` 与 `source` 统计/列表互不混算；跨用户与越权请求返回 `403` 且无数据改动；未登录访问已注册用户数据返回 `401` | `test_phase2_auth_and_guest.py::test_student_cross_user_access_and_data_isolation` | **已通过**（实跑：A/B 双向跨用户读写均 403，normal/demo 统计隔离） |
| M-05 | 学生不能调用管理接口 | `GET /api/v1/admin/users`、`GET /api/v1/admin/feedbacks`、`PATCH /api/v1/admin/users/{userId}/status`、`POST /api/v1/admin/exercises`、`DELETE /api/v1/admin/feedbacks/{id}` | 1. 学生登录取得 Token；2. 依次请求管理接口；3. 校验响应与管理数据是否被修改 | 学生访问管理接口返回 `403`；未登录或无效 Token 返回 `401`；不泄露管理数据、不产生修改 | `test_phase2_auth_and_guest.py::test_student_cannot_call_admin_endpoints` | **已通过**（实跑：学生 403、未登录/无效 Token 401，管理数据无改动） |
| M-06 | 管理员动作（用户/动作库/反馈）与反馈流程 | `POST /api/v1/auth/login`（管理员）；`GET /api/v1/admin/users`、`PATCH /api/v1/admin/users/{userId}/status`、`POST/PATCH/DELETE /api/v1/admin/exercises`、`GET/DELETE /api/v1/admin/feedbacks`、`POST/GET /api/v1/feedbacks` | 1. 管理员登录，查看用户列表（不返回密码哈希），禁用/启用学生并验证旧 Token 立即 `403`、管理员不能禁用自己 `400`；2. 管理员新增/编辑/删除自定义动作，被活动引用的动作删除返回 `409`；3. 学生提交反馈（评分 1~5 或 `null`、内容必填/空白/超长校验），管理员查看并删除反馈；4. 核对数据持久化 | 管理接口按契约成功返回且不泄露 `password_hash`；禁用后旧 Token 与登录均 `403`，重新启用恢复；管理员自禁用 `400`；被引用动作删除 `409`；反馈非法入参返回 `400`，管理员可查看/删除；学生调管理反馈接口 `403` | `test_phase2_auth_and_guest.py::test_admin_manage_users_status_and_self_disable`、`test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_feedback_submit_validation_and_admin_management` | **已通过（API 层，基线 9ba75686）**（用户状态/禁用旧 Token 403/自禁用 400、动作库 CRUD 与引用 409、反馈校验与管理、无密码哈希泄露）。**边界**：② 禁用在线学生后旧页循环请求、仅提示一次、清除失效登录态与刷新不再循环属浏览器路径，见 3.3 |
| M-07 | 专注计时与提醒流程（`accept` / `snooze` / `skip`） | `POST /api/v1/sessions`、`PATCH /api/v1/sessions/{id}`；`POST/GET /api/v1/reminders`；`POST/GET /api/v1/activities`；`GET /api/v1/stats/daily` | 1. 学生创建 `normal` 会话并依次 `paused` → `running` → `completed`，另建会话手工 `ended`，测试终态非法流转；2. 提醒第 1 轮第 1 次 `accept`、同轮 `snooze` 第 2 次、另一轮 `skip`；3. `accept` 后创建活动记录；4. 查询列表、UTC+8 日期过滤与每日统计（含默认最近 7 天与 `source` 隔离） | 状态流转符合契约，非法流转返回 `409`；`skip` 不生成活动记录；`snooze` 同轮 `attemptNo` 递增；UTC+8 自然日连续返回；`focusSeconds` 计入 `completed`/`ended`，`skip` 计入分母、`snooze` 不计入分母；仅 skip 时 completed=0、skipped=1，分母为 1、达标率 `0.0`；仅当 completed+skipped=0 时分母为 0、`breakCompletionRate` 为 `null` | `test_phase2_business_flows.py::test_focus_reminder_activity_flow_and_daily_stats` | **已通过（API 层，基线 9ba75686）**（状态流转/409、accept/snooze/skip、3 日 UTC+8 统计 720/1/1/1/0.5、默认 7 天与 demo 隔离） |
| M-08 | 重复提交幂等防重复 | `POST /api/v1/sessions`；`POST /api/v1/reminders`；`POST /api/v1/activities` | 1. 同一会话 ID 重复提交；2. 同一 `(sessionId, roundNo, attemptNo)` 换新 ID 重复提交提醒；3. 同一活动 ID 与同一非空 `reminderId` 换新 ID 重复提交活动；4. 查询列表计数 | 首次创建返回 `201`；重复提交返回 `200` 与已存在记录（返回原 `id`），不新增第二条、不重复计数 | `test_phase2_business_flows.py::test_duplicate_submissions_are_idempotent` | **已通过**（实跑：三类重复提交均 200 返回原记录，列表计数不变） |
| M-09 | 修改 / 删除纠错后统计重算 | `PATCH/DELETE /api/v1/activities/{id}`；`DELETE /api/v1/reminders/{id}`；`DELETE /api/v1/sessions/{id}`；`GET /api/v1/stats/daily` | 1. `PATCH` 活动记录仅改 `exerciseId`（自动带出标题）、`completedAt` 置 `null` 后恢复、非法 `durationSeconds` 与完成时间早于开始时间；2. 删除单条提醒后查询活动记录与统计；3. 删除会话后查询会话、提醒、活动记录与统计；4. 删除活动记录并测试不存在资源重复删除 | `PATCH` 非法参数 `400` 且原数据不变；`exerciseId` 变更自动同步 `exerciseTitle`；`completedAt` 置 `null` 后完成次数减少（仅 skip 时 completed=0、skipped=1，分母为 1、达标率 `0.0`，不是分母 0/null）；仅当 completed+skipped=0 时分母为 0、达标率 `null`；删除提醒后活动记录保留、`reminderId=null`、`sessionId` 保留；删除会话后提醒级联删除、活动记录保留且 `sessionId`/`reminderId` 均为 `null`、完成计数保留、focus/skip/snooze 移除、达标率重算；`DELETE` 返回 `204` 且幂等 | `test_phase2_corrections_stats.py::test_patch_activity_validation_and_auto_title`、`test_delete_session_reminder_activity_recomputes_stats_and_nulls_links` | **已通过（API 层，基线 9ba75686）**（自动标题、completedAt null 后仅 skip 时分母为 1 达标率 0.0、分母为 0 时 null、删提醒/会话/活动置空级联与幂等 204 均符合） |
| M-10 | 清空 / 重置示例与正常数据隔离 | `POST /api/v1/users/{userId}/data/reset`（`source=demo\|normal`，`action=reseed\|clear`） | 1. 游客 `demo-user` 设置非默认值后执行 `demo+clear` 与 `demo+reseed`，核对示例数量（10 会话 / 11 提醒 / 6 活动）、`demo-user` 恢复全部 `DEFAULT_DEMO_SETTINGS` 与近 7 天统计基准（6/9），并确认 `normal-user` 正常数据不受影响；2. 普通学生 A 设置非默认关闭状态（normal 25/3、demo 15/3、reminderEnabled=false、soundEnabled=false），执行 `demo+clear` 与 `demo+reseed`，验证清空保持当前设置、重置仅恢复演示专属时长（10/5）、保留 normal 25/3 与共用开关 false，并重启验证设置持久化；3. 执行 `normal+clear` 与非法组合、越权重置 403、动作库不受影响 | `demo-user` 执行 `demo+reseed` 恢复全部默认设置（45/5/10/5/true/true）与 10/11/6 示例；普通学生 `demo+clear` 设置保持当前值；普通学生 `demo+reseed` 仅恢复演示专属值 `demoFocusSeconds=10`、`demoSnoozeSeconds=5`，保留 normal 设置与共用偏好（`reminderEnabled=false`、`soundEnabled=false` 保持 false）；`normal+clear` 仅清空 normal 且 demo 保留、设置保持；非法组合 `400`；越权 `403`；设置重启持久化 | `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`、`test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences` | **未通过（基线 9ba75686，缺陷④）**：更新后在基线临时组合运行 2 项失败，均因普通学生 `demo+reseed` 后 `reminderEnabled`/`soundEnabled` 被置 true（期望 false）；`demo-user` 恢复全部默认、普通学生 normal 25/3 保留与 `demo+clear` 保持断言通过。**边界**：前端正常专注结束后是否实际弹出提醒属浏览器路径，见 3.3。待新实现修复集成提交干净检出复跑 |
| M-11 | 服务重启后 SQLite 持久化与跨会话空态 | 启动/停止 `uvicorn app.main:app` 子进程；`POST /api/v1/auth/login`、`GET /api/v1/auth/me`；`/api/v1/sessions`、`/api/v1/reminders`、`/api/v1/activities`、`/api/v1/feedbacks`、`/api/v1/stats/daily`、`/api/v1/users/{userId}/setting`、`POST /api/v1/users/{userId}/data/reset`；`/api/v1/admin/users` | 1. 使用临时 SQLite 文件与固定 `STUDYWELL_JWT_SECRET`、随机管理员环境变量启动服务；2. 写入设置、会话、提醒、活动、反馈并验证第二个学生与独立游客越权 401/403；3. 学生显式 `demo+clear` 清空演示（含从未初始化学生对比）；停止进程并用同一 SQLite 文件与同一 JWT 密钥重启新进程；4. 用全新 HTTP 客户端（无旧 Cookie/Token）重新登录该学生并多次跨会话登录，断言演示 sessions/reminders/activities 不复活、stats 为 0/null 空态、登录不自动触发 reset 或播种；5. 显式 `demo+reseed` 后恢复 10/11/6 与整体达标率 66.7% | 重启后旧 Token/重新登录/管理员/数据/统计保持；清空后的 demo 跨重启与跨全新登录持续为空、不自动回填；从未初始化学生登录也不自动播种；只有显式 `data/reset(demo+reseed)` 才恢复 10 会话/11 提醒/6 活动与 6/(6+3)≈66.7% 达标率；第二个学生与独立游客不能读写他人记录（403/401） | `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state`、`test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed` | **API 回归已通过（基线 9ba75686 临时组合）**；**边界**：③ 新浏览器登录后前端自动 POST data/reset、跨会话状态区分属浏览器/前端路径，不能以 API 回归通过宣称浏览器路径通过，见 3.3。待新修复集成提交干净检出复跑 |
| M-12 | 注册 / 登录 / 登出 / 凭据方式 | `POST /api/v1/auth/register`、`POST /api/v1/auth/login`、`GET /api/v1/auth/me`、`POST /api/v1/auth/logout` | 1. 注册新学生（校验返回 `user`/`token`、角色、`isActive`、不返回密码字段、写 HttpOnly Cookie `studywell_token`）；2. 校验重名 `409`、密码过短被拒、错密 `401`；3. 分别用 Cookie 与 Bearer Token 访问 `/auth/me`；4. 登出确认 Cookie 清除且 `/auth/me` 回到游客态；5. 重新登录 | 注册 `201`、重名 `409`、错密 `401`、登录 `200`；Cookie 带 `HttpOnly` 并在登出后清除；Bearer 与 Cookie 均可认证；`/auth/me` 在登录/游客状态返回符合契约的结构 | `test_phase2_auth_and_guest.py::test_register_login_me_logout_and_duplicate` | **已通过**（实跑：注册 201/Cookie HttpOnly/重名 409/短密码拒绝/错密 401/登出清 Cookie/Bearer+Cookie `/auth/me`） |

---

### 3.3 返工问题验证边界（① ~ ⑤）

> 以下边界用于避免把 API 用例通过误写成浏览器/脚本路径已通过；每一项的验证方式与当前状态必须如实区分。

| 编号 | 问题摘要 | pytest / API 覆盖情况（本次实际执行） | 独立验收 / 浏览器 / 脚本路径要求 | 当前状态 |
| :--- | :--- | :--- | :--- | :--- |
| ① | Windows PowerShell 5.1 无 dist/node_modules/.venv 环境运行 `SourceCode/start_local.ps1` 缺 fastapi 时提前退出，应自动安装并在真实安装失败时明确报错 | **不由 pytest 覆盖**；本分支测试不运行启动脚本 | 需在无 dist/node_modules/.venv 的全新 Windows PowerShell 5.1 环境运行脚本，验证自动安装成功与失败明确报错 | 待修复实现集成后的脚本路径独立验收，不得记为 pytest 通过 |
| ② | 禁用在线学生后旧页只点一次专注触发 `ACCOUNT_DISABLED` 携旧 Cookie 循环请求与多条 403 提示；需停止重入、清除失效登录态、只提示一次、刷新不再循环 | 仅覆盖 API 鉴权边界：禁用后旧 Token `/auth/me`、业务接口与登录均返回 `403`（`test_admin_manage_users_status_and_self_disable`）；**不覆盖**前端循环请求、提示次数、Cookie 清理与刷新行为 | 需浏览器独立验收：禁用学生已打开旧页点击专注，验证请求停止重入、仅 1 次提示、失效登录态清除、刷新页面不再循环 | API 鉴权部分已通过旧基线；浏览器路径待独立验收，不得记为 pytest 通过 |
| ③ | 学生清空演示后重启并在新浏览器登录，前端自动 POST `data/reset` 使 6 条演示记录复活；需区分从未初始化与主动清空、跨会话为空、仅显式重置恢复 | 新增 `test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed`：清空→重启→全新客户端登录→空态与 stats 0/null→显式 `demo+reseed` 恢复 10/11/6 与 66.7%；并验证从未初始化学生登录不自动播种。该 API 回归在旧基线 9ba75686 上通过（旧后端本身不自动播种） | 浏览器独立验收：学生清空演示→重启→全新浏览器登录，验证前端不再自动 POST `data/reset`、本地/服务端状态区分从未初始化与主动清空、跨会话保持空态；API 回归通过不代表浏览器路径通过 | API 回归已通过旧基线；③ 前端自动 reset 浏览器路径待独立验收 |
| ④ | 普通学生 demo 重置应仅重置演示专属值，保留 normal 与共用偏好（`reminderEnabled`/`soundEnabled=false`）；专用 `demo-user` 可恢复全部默认 | 更新 `test_reset_demo_and_normal_isolation_and_validation` 断言并新增 `test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`（覆盖非默认关闭时 clear/reseed 与重启持久化）；旧基线 9ba75686 上 2 项均失败（开关被置 true），待新实现修复后复跑 | 浏览器独立验收：普通学生在 `reminderEnabled=false`、`soundEnabled=false` 时正常专注结束不实际弹提醒；`demo-user` 重置恢复演示默认；API 断言与设置持久化不能替代前端提示行为验证 | API 回归已在旧基线暴露缺陷（失败 2 项）；待修复集成复跑；浏览器提醒抑制路径待独立验收 |
| ⑤ | 后端模式刷新时仅阻断 health，误进静态模式并补录报成功、恢复后看不到记录；需区分静态与后端入口，后端失败提示、可重试不伪成功，静态独立运行 | **不由 pytest 覆盖**；M-01 仅验证同源 `/studywell/` 托管、`/` 重定向与临时前端 dist 夹具 | 浏览器独立验收：后端模式 health 中断/恢复时刷新页面，验证不落入静态模式、不伪成功补录、有失败提示与重试入口、恢复后记录可见；静态版（GitHub Pages）仍可独立运行 | 待浏览器独立验收，不得记为 pytest 通过 |

---

## 四、第二阶段回填记录（执行后填写）

| 回填项 | 内容 | 状态 |
| :--- | :--- | :--- |
| 接口与运行对齐约定 | 已按全栈实现约定的入口、临时库环境变量、认证方式、角色与管理端路径编写并实跑用例（见 3.1） | 已对齐并实跑 |
| 提交 SHA 记录 | 应用里程碑 `ba5e1941531999099251abea70227626c629fa15`；测试分支基线 `060a414e1d6da14b7e22380d37a858d102284760`；真实 HTTP 用例提交 `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`；当前集成基线 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`；历史集成 `23557467de65ad6f29cba9fcfa0b38d275774452`；新实现修复集成 SHA 待提供 | 已回填（新集成待补） |
| 实跑日期与执行环境 | 2026-12-19；Windows；Python 3.14.2；pytest 9.2.0；httpx 0.29.0；FastAPI 0.168.3；uvicorn 0.58.0；PyJWT 2.15.1；bcrypt 5.1.0；SQLite 临时文件 | 已回填 |
| 返工阶段验证结果 | SQLite 子集新环境（仅测试依赖）：`37 passed in 5.29s`；基线 9ba75686 临时组合（更新后 54 项测试）：`2 failed, 52 passed in 43.11s`（0 skipped，失败均对应缺陷④）；SQLite 子集与基线失败详情见第二节及 test-report | 基线差异已记录 |
| 返工用例修改与新增 | 修正 `test_reset_demo_and_normal_isolation_and_validation` 共用开关断言；新增 `test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`、`test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed`；总测试数 54（37 SQLite + 17 HTTP） | 已修改并验证基线差异 |
| 缺陷与偏差记录 | 旧基线 9ba75686 缺陷④：普通学生 `demo+reseed` 将 `reminderEnabled`/`soundEnabled` 置 true（期望 false），2 项回归失败；③ 浏览器自动 POST reset 路径待独立验收；①②⑤ 属脚本/浏览器路径见 3.3；无 mock、无弱化断言、无实现修改 | 待新修复集成复跑 |
| 未验证项 | 新实现修复集成提交（SHA 待提供）的干净检出全套复跑与最终 54 项通过计数；① PowerShell 脚本、② 浏览器旧页循环、③ 新浏览器自动 reset、④ 前端实际弹提醒、⑤ 静态/后端入口与失败重试等浏览器路径均需独立验收；真实前端生产构建完整浏览器交互不在 pytest 范围 | 待后续完成 |

> 本节当前不是最终通过结论：需等待新实现修复集成提交 SHA 提供后，在仓库外临时目录干净检出该集成提交（不叠加外部测试文件）按运行测试指南执行全套，并按真实结果更新本表与 test-report；失败时保留失败用例与脱敏后的现场信息，不弱化断言、不使用 mock 绕过。
