# StudyWell（学憩）第二阶段 API 验收矩阵

> 文档状态：初版（第一阶段独立 SQLite 数据层验证已完成；第二阶段真实 HTTP 接口验收待执行并回填）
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
| **已通过** | 已按对应命令真实执行，保留完整输出或可复现证据，且所有断言通过 |
| **未通过** | 真实执行后存在失败用例；失败用例与原始输出原样保留，不弱化断言、不使用 mock 绕过 |
| **待实跑** | 尚未基于 `feat/v2-fullstack` 的明确提交执行真实服务与真实 SQLite 临时库验证 |
| **待补充** | 对应 pytest 用例名待第二阶段测试编写后回填 |

回填规则：

1. 第二阶段 HTTP 验收必须基于全栈实现分支 `feat/v2-fullstack` 的**明确 commit SHA**，在临时目录检出该提交并叠加本分支测试文件，使用真实 FastAPI 服务与真实 SQLite 临时库执行；不得以 mock、内存假数据或直接改实现代码的方式替代。
2. 未实际执行或执行未通过的条目**不得标记为「已通过」**；执行失败时保留失败用例、原始报错与复现步骤。
3. 本表 HTTP 接口路径以 [`docs/spec/data-and-api.md`](../spec/data-and-api.md) 第 3 节契约为基准；登录、角色、管理端接口路径与状态码（`401` / `403` / `404`）以 `feat/v2-fullstack` 明确提交的实际契约为准，并在回填时注明差异。
4. 第一节的独立 SQLite 验证只证明 `SourceCode/db/schema.sql` 的数据层约束与删除语义正确，**不等同于** HTTP 接口验收通过。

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

**第一阶段实际执行证据（2026-12-19）：**

```text
执行命令：python -m pytest SourceCode/backend/tests -q
运行环境：Windows / Python 3.14.2 / pytest 9.2.0 / 标准库 sqlite3
完整输出：
.....................................                                    [100%]
37 passed in 5.45s
```

---

## 三、第二阶段真实接口验收矩阵（HTTP，待实跑）

> 以下条目均基于 `feat/v2-fullstack` 的明确提交执行后回填；**当前全部为「待实跑」或「待补充」，尚未标记通过。**

| 编号 | 验收项 | 接口 / 方法（契约基准，具体路径以实跑提交为准） | 验收步骤 | 预期结果 | 对应 pytest 用例 | 证据 / 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| M-01 | 游客访问与定位 | 前端入口 `GET /`、登录/游客引导页；受保护接口（如 `GET /api/v1/sessions`）；管理接口（如 `GET /api/v1/admin/users`，待对齐） | 1. 未登录打开全栈前端入口，确认可打开登录/游客引导页并定位到公开页面与静态资源；2. 未登录直接请求受保护业务接口；3. 未登录请求管理接口；4. 对照静态原型 GitHub Pages 入口（免登录、hash 路由）确认两种形态定位不同 | 前端入口可访问、路由定位正确；未登录请求受保护接口返回 `401` 且不返回业务数据；未登录访问管理接口返回 `401`；静态原型与全栈版入口区分明确 | 待第二阶段编写（计划 `tests_phase2/test_guest_access.py`） | 待补充 / **待实跑** |
| M-02 | 用户设置读写与边界校验 | `GET /api/v1/users/{userId}/setting`；`PUT /api/v1/users/{userId}/setting` | 1. 新用户首次 `GET` 获取默认设置；2. `PUT` 提交合法六字段并再次 `GET`；3. 分别提交越界值（`normalFocusMinutes` 0/181、`normalSnoozeMinutes` 0/61、`demoFocusSeconds` 0/601、`demoSnoozeSeconds` 0/301）与缺字段；4. 检查数据库/再次 `GET` 数据 | 首次 `GET` 返回默认值；合法更新返回 `200` 与更新后的 `Setting`、服务端刷新 `updatedAt`；越界或缺字段返回 `400` 统一错误格式且数据未变化 | 待补充 | 待补充 / **待实跑** |
| M-03 | 动作库查询与内置动作 | `GET /api/v1/exercises` | 1. 登录后查询动作库；2. 执行演示数据重置与清空后再次查询；3. 核对默认 6 条内置动作与字段映射 | 返回 `200` 与 `ExerciseItem[]`，`steps` 为字符串数组，内置 6 条动作齐全；动作库不受示例数据重置/清空影响 | 待补充 | 待补充 / **待实跑** |
| M-04 | 不同学生数据隔离 | 登录/注册（待对齐）；`/api/v1/sessions`、`/api/v1/reminders`、`/api/v1/activities`、`/api/v1/stats/daily`、`/api/v1/feedbacks` 的读写接口 | 1. 注册并登录两个不同学生账号 A、B；2. A 在 `demo` 与 `normal` 各写入会话、提醒、活动记录、反馈；3. A 查询列表与统计；4. B 查询各列表与统计；5. B 使用 A 的资源 ID 尝试读取、修改、删除；6. 核对返回数据与数据库 | B 只能看到自己的数据且统计按用户与 `source` 独立、不混算；B 对 A 资源的越权操作被拒（`403` 或 `404`，以该提交契约为准）且无数据改动；A 的 `demo` 与 `normal` 数据互不混算 | 待补充 | 待补充 / **待实跑** |
| M-05 | 学生不能调用管理接口 | 学生登录凭证；管理接口（用户管理、动作库管理、反馈管理，具体路径待对齐） | 1. 学生登录并取得会话凭证；2. 依次请求管理接口的 `GET` / `POST` / `PATCH` / `DELETE`；3. 核对响应状态码、错误格式以及管理数据是否被修改 | 学生访问管理接口返回 `403`（未登录返回 `401`，状态码以该提交契约为准），返回统一错误格式，不泄露管理数据、不产生任何修改 | 待补充 | 待补充 / **待实跑** |
| M-06 | 管理员动作（用户/动作库/反馈）与反馈提交 | 管理员登录（待对齐）；管理用户接口、动作库管理接口、`GET /api/v1/feedbacks`；`POST /api/v1/feedbacks` | 1. 学生/游客提交反馈：`rating` 为 1~5 或 `null`、`content` 必填并检查空白/长度边界；2. 管理员登录查看反馈列表并执行管理动作；3. 管理员新增、编辑、删除自定义动作；4. 管理员查看并管理用户；5. 核对内置动作及被引用动作的删除行为 | 反馈提交成功返回 `201` 与完整对象，非法内容/评分返回 `400`（或契约规定的校验状态码）；管理员可查看与管理反馈、用户、动作库；学生调用管理接口被拒；被活动记录引用的动作删除遵循契约（数据库为 `RESTRICT`）；所有修改持久化到 SQLite | 待补充 | 待补充 / **待实跑** |
| M-07 | 专注计时与提醒流程（`accept` / `snooze` / `skip`） | `POST /api/v1/sessions`、`PATCH /api/v1/sessions/{id}`；`POST/GET /api/v1/reminders`；`POST /api/v1/activities`；`GET /api/v1/stats/daily` | 1. 学生创建 `demo` / `normal` 会话，状态 `running`；2. `PATCH` 依次 `paused` → `running` → `completed`，另建会话测试手动 `ended`，并测试非法状态流转；3. 提醒第 1 轮第 1 次 `accept`，同轮 `snooze` 后第 2 次提醒 `attemptNo=2`，另建一轮 `skip`；4. `accept` 后创建活动记录（`completedAt` 非空）；5. 查询会话、提醒、活动与每日统计 | 状态流转符合契约，非法流转返回 `409`；`accept` / `snooze` / `skip` 正确落库且同轮延后 `attemptNo` 递增；`skip` 不生成活动记录；`completed` 会话计入 `focusSeconds`；`completed` 活动计入 `completedBreakCount`；`skip` 计入达标率分母、`snooze` 不计入分母；分母为 0 时 `breakCompletionRate` 为 `null`；统计按用户与 `source` 过滤 | 待补充 | 待补充 / **待实跑** |
| M-08 | 重复提交幂等防重复 | `POST /api/v1/sessions`；`POST /api/v1/reminders`；`POST /api/v1/activities` | 1. 使用同一会话 ID 重复提交 `POST /sessions`；2. 使用同一 `(sessionId, roundNo, attemptNo)` 重复提交 `POST /reminders`；3. 使用同一活动 ID 或同一非空 `reminderId` 重复提交 `POST /activities`；4. 包含快速连点/并发重复请求场景；5. 查询列表与统计 | 首次创建返回 `201`；重复提交返回 `200` 与已存在记录，不新增第二条、不重复计数；记录总数与统计与单次提交一致；数据库唯一约束与接口幂等行为一致 | 待补充 | 待补充 / **待实跑** |
| M-09 | 修改 / 删除纠错后统计重算 | `PATCH/DELETE /api/v1/activities/{id}`；`DELETE /api/v1/reminders/{id}`；`DELETE /api/v1/sessions/{id}`；`GET /api/v1/stats/daily` | 1. `PATCH` 活动记录修改 `exerciseId` 且不传 `exerciseTitle`、将 `completedAt` 置 `null`，并测试非法 `durationSeconds` 与完成时间早于开始时间；2. 删除活动记录后查询列表与统计；3. 删除单条提醒后查询活动记录与统计；4. 删除专注会话后查询会话、提醒、活动记录与统计，并检查 `PRAGMA foreign_key_check` | `PATCH` 非法参数返回 `400` 且原数据不变；删除活动后完成次数、达标率与趋势立即重算，分母为 0 返回 `null`；删除提醒后活动记录保留、`reminderId` 为 `null`、`sessionId` 保留，完成统计不丢失；删除会话后关联提醒级联删除（`focusSeconds`、`skip`、`snooze` 移除），活动记录保留且 `sessionId`、`reminderId` 均为 `null`，完成次数与达标率分子保留，无悬空引用；`DELETE` 返回 `204` 且幂等 | 待补充 | 待补充 / **待实跑** |
| M-10 | 清空 / 重置示例与正常数据隔离 | `POST /api/v1/users/{userId}/data/reset`（`source=demo\|normal`，`action=reseed\|clear`） | 1. 同一用户在 `normal` 写入记录并修改设置；2. 执行 `demo/reseed`，核对 `demo` 与 `normal` 数据及设置；3. 执行 `demo/clear`，核对两模式数据与设置、刷新/重新查询确认空态保持；4. 执行 `normal/clear`，核对 `demo` 数据保留；5. 提交非法组合（如 `normal/reseed`、未知 `action`）；6. 查询动作库 | `demo/reseed` 仅重建该用户 `demo` 示例数据并恢复演示默认设置，`normal` 数据与设置不变；`demo/clear` 仅清空 `demo` 数据且设置保持，`normal` 不变；`normal/clear` 仅清空 `normal` 数据且 `demo` 不变；非法组合返回 `400` 且无数据改动；成功返回 `{ok, source, action}`；内置动作库不受影响 | 待补充 | 待补充 / **待实跑** |
| M-11 | 服务重启后 SQLite 持久化 | 启动 / 停止全栈服务进程；登录与 `/api/v1/sessions`、`/api/v1/reminders`、`/api/v1/activities`、`/api/v1/stats/daily`、`/api/v1/feedbacks`、`/api/v1/users/{userId}/setting` | 1. 使用临时目录中的 SQLite 文件启动服务（启动参数以 `feat/v2-fullstack` 契约为准）；2. 登录并写入用户、设置、会话、提醒、活动、反馈；3. 记录资源 ID 与统计结果；4. 停止进程并确认退出；5. 使用同一临时 SQLite 文件重启服务；6. 重新登录并查询全部数据与统计 | 重启后用户、设置、会话、提醒、活动、反馈与统计结果与重启前完全一致；SQLite 文件位于临时目录且未提交仓库；无内存态数据丢失 | 待补充 | 待补充 / **待实跑** |

---

## 四、第二阶段回填记录（执行后填写）

| 回填项 | 内容 | 状态 |
| :--- | :--- | :--- |
| 全栈实现分支与提交 SHA | `feat/v2-fullstack` @ 待回填 | 待回填 |
| 实跑日期与执行环境 | 待回填（操作系统、Python、依赖版本） | 待回填 |
| 执行命令与完整输出 | 待回填（真实 HTTP 测试命令与完整 pytest 输出） | 待回填 |
| 用例映射与通过 / 失败统计 | 待回填（每条矩阵对应的 pytest 用例名与实际结果） | 待回填 |
| 缺陷与偏差记录 | 待回填（失败用例、原始报错、实际状态码/路径与契约差异） | 待回填 |

> 再次强调：在完成上述真实执行并保存证据之前，第三节所有条目均保持「待实跑」，不得标记为通过。
