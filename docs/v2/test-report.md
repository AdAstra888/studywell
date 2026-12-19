# StudyWell（学憩）第二阶段真实接口验收测试报告

> 报告日期：2026-12-19
>
> 应用提交：`feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15`
>
> 测试提交：`feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`（测试用例与夹具提交；文档与本报告随后提交于同一分支）
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/v2/run-and-test-guide.md`](run-and-test-guide.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)

---

## 一、结论摘要

- 在仓库外的临时组合环境中，将应用提交 `ba5e1941531999099251abea70227626c629fa15` 与本分支 `SourceCode/backend/tests/` 叠加，安装应用依赖与测试依赖后，启动真实 `uvicorn app.main:app` 本地进程（仅 `127.0.0.1` 随机空闲端口）并使用真实 SQLite 临时文件、通过真实 HTTP 请求执行全部测试。
- **最终结果：52 passed, 0 failed, 0 skipped**（37 项第一阶段 SQLite 数据层验收测试 + 15 项第二阶段真实 HTTP 接口验收测试），总耗时 37.18s。
- 执行命令：`python -m pytest SourceCode/backend/tests -q`

```text
....................................................                     [100%]
52 passed in 37.18s
```

- **首轮执行记录（测试假设修正，不属于实现缺陷）**：首轮实跑为 `51 passed, 1 failed in 37.57s`，失败用例为 `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`，失败原因是测试曾期望普通学生账户执行 `demo+reseed` 时 `normalFocusMinutes` / `normalSnoozeMinutes` 也重置为 45 / 5。核对 [`docs/spec/data-and-api.md`](../spec/data-and-api.md) §3.9 与 §5.4「重置示例数据不影响正常模式当前设置」以及数据库 `user_setting` 为每用户单行同时保存两模式设置后，修正测试假设：`demo-user` 账户执行 `demo+reseed` 恢复全部默认设置；普通学生账户仅恢复演示相关字段与提醒/声音开关，保留正常模式专注/延后设置；并补充 `demo+clear` 保持当前设置的断言与 `demo-user` 完整默认值验证。修正后未改动任何实现代码，复跑 `52 passed`。
- **未修改实现代码**：应用提交检出目录中实现文件均未改动，`git status` 仅显示叠加的 `SourceCode/backend/tests/` 为未跟踪目录；本分支仅提交 `SourceCode/backend/tests/` 与 `docs/v2/` 文件。

---

## 二、测试方法与运行环境

### 2.1 组合方式

1. 在仓库外的临时目录初始化临时 Git 仓库，从 `https://github.com/AdAstra888/studywell.git` 获取 `feat/v2-fullstack` 并检出提交 `ba5e1941531999099251abea70227626c629fa15`，核对 `git rev-parse HEAD` 完全一致。
2. 将 `feat/v2-tests` 的 `SourceCode/backend/tests/` 叠加到临时检出的 `SourceCode/backend/tests/`；不改动任何实现文件。
3. 在仓库外临时虚拟环境安装 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`。

### 2.2 真实服务与临时库隔离

- 每个第二阶段测试用例由 pytest 夹具独立启动真实 `uvicorn app.main:app` 子进程：工作目录 `SourceCode/backend`，仅监听 `127.0.0.1` 的随机空闲端口，启动后轮询 `GET /api/v1/health` 至就绪。
- 每个测试传入临时环境变量：`STUDYWELL_DB_PATH`（pytest `tmp_path` 下的 SQLite 文件）、随机生成的 `STUDYWELL_JWT_SECRET`、`STUDYWELL_PORT`、临时随机 `STUDYWELL_ADMIN_USERNAME` 与 `STUDYWELL_ADMIN_PASSWORD`、临时前端 dist 目录 `STUDYWELL_FRONTEND_DIST`。
- 所有请求由 `httpx` 通过真实 HTTP 发出；不使用 mock、不使用内存假数据、不绕过鉴权、不跳过失败用例。
- 重启持久化用例 `test_restart_persists_sqlite_data_and_cleared_state` 终止首个 `uvicorn` 进程后，使用**同一 SQLite 文件路径**与**同一 `STUDYWELL_JWT_SECRET`** 重新启动新的 `uvicorn` 进程；验证旧 Token 仍有效、重新登录可行、管理员可登录、数据与统计持久化、清空后的 `demo` 空态不回填，并在重启后验证第二个学生（旧 Token 与重新登录）跨用户读写返回 `403`、独立游客会话访问已注册学生数据返回 `401`。
- 所有测试结束后销毁子进程；临时数据库、服务日志、虚拟环境与检出目录全部位于仓库外临时目录，未写入仓库。

### 2.3 凭据与脱敏

- 测试账号、管理员用户名/密码、JWT 密钥全部在运行时随机生成，不使用任何固定或真实凭据；仓库、文档与测试输出不留存凭据。
- 测试断言与启动失败信息统一经过 `phase2_support.sanitize_sensitive_text` 脱敏，对 Authorization、Cookie、`studywell_token`、Bearer Token、password/token/secret 字段与用户名做 `<REDACTED>` 处理；失败时服务日志仅保留脱敏摘要。
- 本报告与验收矩阵不包含请求头中的 Token、Cookie、密码或密钥。

### 2.4 运行环境

| 项目 | 版本 / 说明 |
| :--- | :--- |
| 操作系统 | Windows |
| Python | 3.14.2 |
| 测试框架 | pytest 9.2.0 |
| HTTP 客户端 | httpx 0.29.0 |
| 应用依赖 | FastAPI 0.168.3、uvicorn 0.58.0、PyJWT 2.15.1、bcrypt 5.1.0、pytest 9.2.0、httpx 0.29.0 |
| 数据库 | SQLite（Python 标准库 sqlite3，临时文件） |

---

## 三、可复跑命令

以下为本次实际执行的完整流程（Windows PowerShell；macOS / Linux 可按同样步骤替换路径与 `python3`）：

```powershell
# 1. 在仓库外临时目录检出应用提交（不修改现有仓库）
$runDir = Join-Path $env:TEMP ("studywell-v2-acceptance-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runDir | Out-Null
git init $runDir
git -C $runDir remote add origin https://github.com/AdAstra888/studywell.git
git -C $runDir -c http.sslBackend=openssl fetch origin feat/v2-fullstack
git -C $runDir checkout ba5e1941531999099251abea70227626c629fa15
if ((git -C $runDir rev-parse HEAD).Trim() -ne "ba5e1941531999099251abea70227626c629fa15") { throw "应用提交不一致" }

# 2. 叠加 feat/v2-tests 的测试文件（不修改实现代码）
Copy-Item -Recurse -Force "<feat-v2-tests工作区>\SourceCode\backend\tests" "$runDir\SourceCode\backend\tests"

# 3. 在仓库外临时虚拟环境安装应用与测试依赖
$venv = "$runDir-venv"
python -m venv $venv
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install -r "$runDir\SourceCode\backend\requirements.txt" -r "$runDir\SourceCode\backend\tests\requirements-test.txt"

# 4. 运行全套测试（真实服务 + 临时 SQLite + 真实 HTTP）
Set-Location $runDir
$env:PYTHONDONTWRITEBYTECODE = "1"
& $py -m pytest SourceCode/backend/tests -q
```

本次实际输出：

```text
....................................................                     [100%]
52 passed in 37.18s
```

说明：

- 若仅在 `feat/v2-tests` 分支检出（不含 `SourceCode/backend/app/main.py`）执行同一命令，第二阶段 15 项用例会因缺少全栈实现被夹具显式跳过，输出为 `37 passed, 15 skipped`，跳过不计为通过；在叠加应用提交 `ba5e194...` 后，全部 52 项实际执行并通过。
- 需要手动启动或重启真实服务验证时，参考 [`docs/v2/run-and-test-guide.md`](run-and-test-guide.md) 第 3 节与第 5 节：设置临时 `STUDYWELL_DB_PATH`、`STUDYWELL_JWT_SECRET`、`STUDYWELL_ADMIN_USERNAME`、`STUDYWELL_ADMIN_PASSWORD`、`STUDYWELL_PORT` 后执行 `python -m uvicorn app.main:app --host 127.0.0.1 --port <端口>`；重启时保持同一 `STUDYWELL_DB_PATH` 文件与同一 `STUDYWELL_JWT_SECRET`。

---

## 四、验收结果明细

### 4.1 第一阶段独立 SQLite 数据层验收（37 项，全部通过）

`test_schema_sqlite.py`、`test_constraints.py`、`test_delete_semantics.py`、`test_stats_contract.py` 共 37 项测试全部通过（0 失败 0 跳过）：覆盖 7 张表与索引、CHECK/枚举与范围约束、两类唯一约束、外键与 `ON DELETE` 语义、删除会话级联删提醒并同时置空活动记录 `sessionId` / `reminderId`、删除单条提醒仅置空 `reminderId`、多条 `NULL reminder_id` 不冲突，以及按契约的统计口径 SQL。详见 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md) 第二节 S-01 ~ S-08。

### 4.2 第二阶段真实 HTTP 接口验收（15 项，全部通过）

| 编号 | 验收项 | 对应 pytest 用例 | 结果 | 证据摘要（实跑） |
| :--- | :--- | :--- | :--- | :--- |
| M-01 | 游客访问与定位 | `test_phase2_auth_and_guest.py::test_health_and_guest_frontend_entry`、`test_guest_identity_and_access_boundaries` | **已通过** | `/api/v1/health` 200；`/` 重定向 `/studywell/`；临时前端 dist 在 `/studywell/` 返回 200；游客 `/auth/me` 返回 `authenticated=false`；游客 userId 可访问与写入；访问已注册用户返回 401；未登录/无效 Token 管理接口 401 |
| M-02 | 用户设置读写与边界 | `test_phase2_business_flows.py::test_user_setting_defaults_update_and_validation` | **已通过** | 默认设置 45/5/10/5/true/true；合法更新 200；9 组越界/缺字段请求均返回 400 且已存设置不变；游客读取 `demo-user` 默认设置 200 |
| M-03 | 动作库查询与内置动作 | `test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **已通过** | 初始 6 条内置动作 ID 与字段齐全、`isBuiltIn=true`；重置与清空后内置动作保持 6 条 |
| M-04 | 不同学生数据隔离 | `test_phase2_auth_and_guest.py::test_student_cross_user_access_and_data_isolation` | **已通过** | 学生 A/B 双向跨用户查询、设置、会话、提醒、活动、反馈、统计读写返回 403 且数据未变；同一学生 `normal` / `demo` 统计隔离 |
| M-05 | 学生不能调用管理接口 | `test_phase2_auth_and_guest.py::test_student_cannot_call_admin_endpoints` | **已通过** | 学生调用用户/动作库/反馈管理接口均为 403；未登录/无效 Token 401；管理数据未产生改动 |
| M-06 | 管理员动作与反馈流程 | `test_phase2_auth_and_guest.py::test_admin_manage_users_status_and_self_disable`、`test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_feedback_submit_validation_and_admin_management` | **已通过** | 管理员用户列表不泄露 `password_hash`；禁用学生后旧 Token 与登录均 403、启用后恢复；管理员自禁用 400；动作库增改删成功、被活动引用删除 409；反馈提交/校验/学生查看/管理员查看删除均符合契约 |
| M-07 | 专注计时与提醒流程 | `test_phase2_business_flows.py::test_focus_reminder_activity_flow_and_daily_stats` | **已通过** | `running`→`paused`→`running`→`completed` 与手动 `ended` 成功、非法流转 409；accept/snooze(attempt 2)/skip 落库且 skip 不生成活动；UTC+8 连续 3 日统计正确（focus 720、completed 1、skipped 1、snoozed 1、达标率 0.5），默认返回最近 7 天，`source` 隔离 |
| M-08 | 重复提交幂等 | `test_phase2_business_flows.py::test_duplicate_submissions_are_idempotent` | **已通过** | 会话同 id、提醒同 `(sessionId, roundNo, attemptNo)`、活动同 id 与同非空 `reminderId` 重复提交均返回 200 并返回原记录 id；列表计数不增加 |
| M-09 | 修改/删除纠错后统计重算 | `test_phase2_corrections_stats.py::test_patch_activity_validation_and_auto_title`、`test_delete_session_reminder_activity_recomputes_stats_and_nulls_links` | **已通过** | 修改 `exerciseId` 自动带出标题；`completedAt=null` 后完成次数 0、仅 skip 时达标率 `0.0`，恢复后恢复 0.5；非法时长/时间 400 且数据不变；删提醒后活动保留且 `reminderId=null`、`sessionId` 保留；删会话后提醒级联清空、活动 `sessionId`/`reminderId` 均为 `null`、统计重算为 completed 保留且 focus/skip/snooze 移除；删除活动后达标率 `null`；重复删除与不存在资源删除 204 |
| M-10 | 清空/重置示例与正常数据隔离 | `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **已通过** | 游客 `demo-user` `demo+clear` 保持当前设置并清空、`demo+reseed` 恢复 10/11/6 示例与全部默认设置及近 7 天 6/3/2 统计；`normal-user` 数据不受影响；学生 A 同用户 `demo+clear`、`demo+reseed`（演示字段与开关恢复、正常 focus/snooze 保留）、`normal+clear` 隔离与设置保持；非法组合 400 无改动；学生 B 越权重置 403；内置动作库不变 |
| M-11 | 服务重启后 SQLite 持久化 | `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state` | **已通过** | 同一 SQLite 文件 + 同一 JWT 密钥重启新进程后：旧 Token `/auth/me` 200、重新登录成功、管理员登录与用户列表正常；设置/会话/提醒/活动/反馈及关联关系与统计完全保留；清空的 demo 保持为空不回填；重启后第二个学生旧 Token 与重新登录跨用户读写均 403、独立游客会话访问学生数据均 401，A 数据保持完整 |
| M-12 | 注册/登录/登出/凭据 | `test_phase2_auth_and_guest.py::test_register_login_me_logout_and_duplicate` | **已通过** | 注册 201 返回 user/token 并写 HttpOnly Cookie `studywell_token`、不返回密码字段；重名 409；短密码被拒；错密 401；Cookie 与 Bearer 均可访问 `/auth/me`；登出 200 清 Cookie 并回到游客态；重新登录成功 |

### 4.3 失败、跳过与未验证项

| 类别 | 数量 | 说明 |
| :--- | :--- | :--- |
| 最终实跑通过 | 52 | 37 项 SQLite + 15 项真实 HTTP |
| 最终实跑失败 | 0 | 无遗留实现缺陷 |
| 最终实跑跳过 | 0 | 组合环境已实际执行全部用例 |
| 首轮测试假设修正 | 1 | `test_reset_demo_and_normal_isolation_and_validation` 首轮失败（见第一节），核对契约后修正测试期望并复跑通过；不涉及实现改动 |
| 未验证项 1 | 1 项 | 集成版本（`feat/v2-tests` 合入 `feat/v2-fullstack` 后）全套测试尚未执行，需在合入后按第三节命令再跑一遍并更新本报告与验收矩阵 |
| 未验证项 2 | 1 项 | 真实前端生产构建产物的完整浏览器交互（点击流程、localStorage 静态原型演示）不在本轮 pytest 范围内；本报告 M-01 使用临时前端 dist 夹具验证同源托管与 `/` 重定向；静态原型检查见第一轮测试说明 |

---

## 五、后续动作

1. 集成版本完成合入后，按本报告第三节可复跑命令对集成后的提交重新执行全套 `python -m pytest SourceCode/backend/tests -q`；若结果有变化，按真实输出更新本报告与 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)，不得弱化断言或用 mock 绕过。
2. 若后续出现失败，保留失败用例与脱敏后的请求/响应状态、payload 摘要与服务日志摘要，并确保不残留任何凭据、密码、Token、Cookie 或密钥。
3. 测试过程不修改实现代码、不推送 `main`、不修改 V1 标签与 GitHub Pages 部署。
