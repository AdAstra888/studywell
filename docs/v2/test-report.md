# StudyWell（学憩）第二阶段真实接口验收测试报告

> 报告日期：2026-12-19
>
> 应用里程碑提交：`feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15`
>
> 集成提交（最终复跑对象）：`feat/v2-fullstack` @ `23557467de65ad6f29cba9fcfa0b38d275774452`
>
> 测试分支提交（已合入集成提交的版本）：`feat/v2-tests` @ `051e92572ac85bacef5d104528639f7def920fe3`
>
> 真实 HTTP 用例提交：`feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/v2/run-and-test-guide.md`](run-and-test-guide.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)
>
> 说明：本报告所在的收尾文档提交位于 `feat/v2-tests` 上 `051e9257` 之后的文档提交（完整 SHA 以远端分支记录为准）；应用实现未做任何改动。

---

## 一、结论摘要

- **最终集成复跑（干净检出，不叠加任何外部测试文件）**：在仓库外临时目录干净检出集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452`，直接使用该提交内现有的 `SourceCode/backend/tests/` 与 `docs/v2/`，在临时虚拟环境安装提交内依赖后，以真实 `uvicorn app.main:app`（仅 `127.0.0.1` 随机空闲端口）+ 临时 SQLite 文件 + 真实 HTTP 请求执行全部测试。
- **最终结果：52 passed, 0 failed, 0 skipped**（37 项第一阶段 SQLite 数据层验收测试 + 15 项第二阶段真实 HTTP 接口验收测试），总耗时 36.93s。
- 执行命令：`python -m pytest SourceCode/backend/tests -q`
- 完整真实输出：

```text
....................................................                     [100%]
52 passed in 36.93s
```

- **里程碑组合环境复跑（历史证据）**：在应用里程碑提交 `ba5e1941531999099251abea70227626c629fa15` 的临时检出上叠加 `feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` 的测试文件运行，同样得到 `52 passed, 0 failed, 0 skipped`，完整输出为 `52 passed in 37.18s`。
- **首轮执行记录（测试假设修正，不属于实现缺陷）**：里程碑首轮实跑为 `51 passed, 1 failed in 37.57s`，失败用例为 `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`，失败点为测试曾期望普通学生账户执行 `demo+reseed` 时 `normalFocusMinutes` / `normalSnoozeMinutes` 也重置为 45 / 5（实际 `normalFocusMinutes` 保持 25）。核对契约后修正测试假设并补充断言，未改动任何实现代码，复跑与集成干净检出复跑均 `52 passed`。详细条款与实测前后值见 §1.2。
- **未修改实现代码**：应用里程碑与集成提交检出目录中实现文件均未改动，复跑前后检出工作区保持干净；本分支仅提交 `SourceCode/backend/tests/` 与 `docs/v2/` 文件。

### 1.1 提交 SHA 清单与 docs/v2 引用核对

| 角色 | 分支 / 提交 | 完整 SHA | 说明 |
| :--- | :--- | :--- | :--- |
| 应用里程碑提交 | `feat/v2-fullstack` | `ba5e1941531999099251abea70227626c629fa15` | FastAPI/SQLite 后端里程碑 1 |
| 测试分支提交（已合入集成提交的版本） | `feat/v2-tests` | `051e92572ac85bacef5d104528639f7def920fe3` | 文档与首版验收报告提交；父提交为 `6d5ffea...` |
| 真实 HTTP 用例提交 | `feat/v2-tests` | `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` | 测试用例与夹具提交（重启后越权检查、失败日志脱敏等）；父提交为 `45c6132` |
| 集成提交（最终复跑对象） | `feat/v2-fullstack` | `23557467de65ad6f29cba9fcfa0b38d275774452` | 无冲突合入 `051e92572ac85bacef5d104528639f7def920fe3`；父提交包含 `81740c7` 与 `051e925` |

核对结果：已逐一检查 `docs/v2/` 中所有提交 SHA 引用，均为上表列出的正确完整 SHA，未发现错误引用；本次已补入集成提交 SHA `23557467de65ad6f29cba9fcfa0b38d275774452` 及其干净检出复跑证据。

### 1.2 重置 / 清空设置语义证据（契约条款与实测前后值）

**对应契约条款：**

- [`docs/spec/data-and-api.md`](../spec/data-and-api.md) **§3.9** `POST /api/v1/users/{userId}/data/reset`：
  - `demo` + `reseed`：“仅删除并重建该用户 `source='demo'` 的示例数据（恢复为与 `INITIAL_DEMO_*` 等价的近 7 天数据），同时将设置恢复为 `DEFAULT_DEMO_SETTINGS`；**不影响** `normal` 数据”。
  - `demo` + `clear`：“仅删除该用户 `source='demo'` 的会话、提醒、活动记录、反馈，不重新播种，返回空数据集（设置保持当前值）；**不影响** `normal` 数据”。
  - `normal` + `clear`：“仅删除该用户 `source='normal'` 的会话、提醒、活动记录、反馈（设置保持当前值）；**不影响** `demo` 数据”。
- [`docs/spec/data-and-api.md`](../spec/data-and-api.md) **§5.4** 独立重置与清空机制：
  - “重置示例数据”行：演示设置恢复为 `DEFAULT_DEMO_SETTINGS`，且“绝对不影响 `studywell_user_v1_*` 全部数据；内置动作库；正常模式当前设置与记录”。
  - “清空示例数据”与“清空正常记录”行：仅将该来源记录写为空，设置保持当前值。
- 数据库 `user_setting` 为每用户单行同时保存正常模式字段（`normalFocusMinutes`、`normalSnoozeMinutes`）与演示模式字段（`demoFocusSeconds`、`demoSnoozeSeconds`）及提醒/声音开关；因此普通学生账户执行 `demo+reseed` 时仅恢复演示字段与开关并保留正常模式设置，专用 `demo-user` 账户执行 `demo+reseed` 时全部设置恢复为默认值。实测断言位于 `SourceCode/backend/tests/test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`，在集成提交 `23557467...` 干净检出中实际运行通过。

**实测前后值 A：普通学生账户（非默认 normal 设置保持不变）**

| 阶段 | normalFocusMinutes | normalSnoozeMinutes | demoFocusSeconds | demoSnoozeSeconds | reminderEnabled | soundEnabled |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 初始默认 | 45 | 5 | 10 | 5 | true | true |
| 学生 A `PUT` 设置为非默认值 | 25 | 3 | 8 | 4 | false | false |
| `demo+clear` 后 | 25 | 3 | 8 | 4 | false | false |
| `demo+reseed` 后 | **25** | **3** | 10 | 5 | true | true |

- `normalFocusMinutes = 25 ≠ 默认 45`、`normalSnoozeMinutes = 3 ≠ 默认 5`，证明学生 A 在 `demo+clear` 与 `demo+reseed` 前后正常模式非默认设置均保持不变；
- `demo` 字段与开关恢复默认（`demoFocusSeconds = 10`、`demoSnoozeSeconds = 5`、`reminderEnabled = true`、`soundEnabled = true`）；
- 学生 A 的 `normal` 会话在 `demo+clear` / `demo+reseed` 前后保留，未被影响。

**实测前后值 B：`demo-user` 账户（恢复 `DEFAULT_DEMO_SETTINGS`）**

| 阶段 | normalFocusMinutes | normalSnoozeMinutes | demoFocusSeconds | demoSnoozeSeconds | reminderEnabled | soundEnabled |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 游客 `PUT` 设置为非默认值 | 30 | 4 | 9 | 6 | false | false |
| `demo+clear` 后 | 30 | 4 | 9 | 6 | false | false |
| `demo+reseed` 后 | 45 | 5 | **10** | **5** | **true** | **true** |

- `demo-user` 账户执行 `demo+reseed` 后，演示设置恢复为 `DEFAULT_DEMO_SETTINGS`（`demoFocusSeconds = 10`、`demoSnoozeSeconds = 5`，同时 `normalFocusMinutes = 45`、`normalSnoozeMinutes = 5`、`reminderEnabled = true`、`soundEnabled = true`）；
- `demo-user` 执行 `demo+reseed` 后恢复 10 条示例会话 / 11 条示例提醒 / 6 条示例活动记录，近 7 天统计 `completed = 6`、`skipped = 3`、`snoozed = 2`，整体达标率 `6 / (6 + 3) ≈ 0.6667`；`normal-user` 正常会话不受影响。

**首轮失败与修正说明：**

- 首轮实跑：`51 passed, 1 failed in 37.57s`；失败用例 `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`，失败断言为普通学生 `demo+reseed` 后 `normalFocusMinutes` 应为 45，实际为 25。
- 核对 §3.9 与 §5.4 后确认：普通学生账户的 `user_setting` 单行同时保存正常/演示设置，`demo+reseed` 不应覆盖正常模式当前设置；测试假设错误而非实现缺陷。
- 修正内容（未弱化断言、未改实现）：将普通学生断言改为显式验证 `normalFocusMinutes` / `normalSnoozeMinutes` 保持 25 / 3、`demoFocusSeconds` / `demoSnoozeSeconds` 恢复 10 / 5 且开关恢复 true；同时补充 `demo+clear` 前后设置保持不变、以及 `demo-user` 非默认设置经 `demo+clear` 保持后经 `demo+reseed` 恢复全部默认值（45 / 5 / 10 / 5 / true / true）的断言。
- 修正后里程碑组合环境复跑 `52 passed`，集成提交 `23557467...` 干净检出复跑同样 `52 passed, 0 failed, 0 skipped`。

---

## 二、测试方法与运行环境

### 2.1 最终集成复跑方式（干净检出、不叠加外部测试文件）

1. 在仓库外临时目录初始化临时 Git 仓库，从 `https://github.com/AdAstra888/studywell.git` 获取 `feat/v2-fullstack` 并检出提交 `23557467de65ad6f29cba9fcfa0b38d275774452`，核对 `git rev-parse HEAD` 完全一致，提交父级包含已合入的 `051e92572ac85bacef5d104528639f7def920fe3`。
2. **不叠加、不复制任何外部测试文件**，直接使用该集成提交内现有的 `SourceCode/backend/tests/`（含 `phase2_support.py` 与全部 `test_phase2_*.py`）及 `docs/v2/`。
3. 在仓库外临时虚拟环境安装提交内 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`，随后在干净检出根目录执行 `python -m pytest SourceCode/backend/tests -q`。
4. 测试运行结束后检查 `git status` 仍为干净、实现文件零改动。

### 2.2 里程碑组合验证方式（首轮与回归证据）

在应用里程碑提交 `ba5e1941531999099251abea70227626c629fa15` 的临时检出上叠加 `feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` 的 `SourceCode/backend/tests/`，同样使用仓库外临时虚拟环境与临时 SQLite 执行，得到 `52 passed in 37.18s`。该方式与最终集成复跑结果一致。

### 2.3 真实服务与临时库隔离

- 每个第二阶段测试用例由 pytest 夹具独立启动真实 `uvicorn app.main:app` 子进程：工作目录 `SourceCode/backend`，仅监听 `127.0.0.1` 的随机空闲端口，启动后轮询 `GET /api/v1/health` 至就绪。
- 每个测试传入临时环境变量：`STUDYWELL_DB_PATH`（pytest `tmp_path` 下的 SQLite 文件）、随机生成的 `STUDYWELL_JWT_SECRET`、`STUDYWELL_PORT`、临时随机 `STUDYWELL_ADMIN_USERNAME` 与 `STUDYWELL_ADMIN_PASSWORD`、临时前端 dist 目录 `STUDYWELL_FRONTEND_DIST`。
- 所有请求由 `httpx` 通过真实 HTTP 发出；不使用 mock、不使用内存假数据、不绕过鉴权、不跳过失败用例。
- 重启持久化用例 `test_restart_persists_sqlite_data_and_cleared_state` 终止首个 `uvicorn` 进程后，使用**同一 SQLite 文件路径**与**同一 `STUDYWELL_JWT_SECRET`** 重新启动新的 `uvicorn` 进程；验证旧 Token 仍有效、重新登录可行、管理员可登录、数据与统计持久化、清空后的 `demo` 空态不回填，并在重启后验证第二个学生（旧 Token 与重新登录）跨用户读写返回 `403`、独立游客会话访问已注册学生数据返回 `401`。
- 所有测试结束后销毁子进程；临时数据库、服务日志、虚拟环境与检出目录全部位于仓库外临时目录，未写入仓库。

### 2.4 凭据与脱敏

- 测试账号、管理员用户名/密码、JWT 密钥全部在运行时随机生成，不使用任何固定或真实凭据；仓库、文档与测试输出不留存凭据。
- 测试断言与启动失败信息统一经过 `phase2_support.sanitize_sensitive_text` 脱敏，对 Authorization、Cookie、`studywell_token`、Bearer Token、password/token/secret 字段与用户名做 `<REDACTED>` 处理；失败时服务日志仅保留脱敏摘要。
- 本报告与验收矩阵不包含请求头中的 Token、Cookie、密码或密钥。

### 2.5 运行环境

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

### 3.1 最终推荐：集成提交干净检出复跑（不叠加外部测试文件）

以下为本次最终实际执行的完整流程（Windows PowerShell；macOS / Linux 可按同样步骤替换临时目录、`python3` 与路径分隔符）：

```powershell
# 1. 在仓库外临时目录干净检出集成提交（不叠加任何外部测试文件）
$runDir = Join-Path $env:TEMP ("studywell-v2-integrated-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runDir | Out-Null
git init $runDir
git -C $runDir remote add origin https://github.com/AdAstra888/studywell.git
git -C $runDir -c http.sslBackend=openssl fetch origin feat/v2-fullstack
git -C $runDir checkout 23557467de65ad6f29cba9fcfa0b38d275774452
if ((git -C $runDir rev-parse HEAD).Trim() -ne "23557467de65ad6f29cba9fcfa0b38d275774452") { throw "集成提交不一致" }

# 2. 不复制外部测试文件，直接使用提交内 SourceCode/backend/tests 与 docs/v2

# 3. 创建临时虚拟环境并安装提交内依赖
$venv = "$runDir-venv"
python -m venv $venv
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install -r "$runDir\SourceCode\backend\requirements.txt" -r "$runDir\SourceCode\backend\tests\requirements-test.txt"

# 4. 运行全套测试（真实 uvicorn + 临时 SQLite + 真实 HTTP）
Set-Location $runDir
$env:PYTHONDONTWRITEBYTECODE = "1"
& $py -m pytest SourceCode/backend/tests -q
```

本次集成提交实际输出：

```text
....................................................                     [100%]
52 passed in 36.93s
```

### 3.2 里程碑组合复跑命令（历史证据）

在应用里程碑提交 `ba5e1941531999099251abea70227626c629fa15` 的临时检出上叠加 `feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` 的 `SourceCode/backend/tests/` 后执行相同安装与测试命令，实际输出：

```text
....................................................                     [100%]
52 passed in 37.18s
```

说明：若仅在 `feat/v2-tests` 分支检出（不含 `SourceCode/backend/app/main.py`）执行同一命令，第二阶段 15 项用例会被夹具显式跳过，输出为 `37 passed, 15 skipped`，跳过不计为通过；请使用完整集成提交或叠加实现的组合环境复跑。

### 3.3 手动启动与重启真实服务

需要手动验证真实服务启动或重启时，参考 [`docs/v2/run-and-test-guide.md`](run-and-test-guide.md) 第 3 节与第 5 节：设置临时 `STUDYWELL_DB_PATH`、`STUDYWELL_JWT_SECRET`、`STUDYWELL_ADMIN_USERNAME`、`STUDYWELL_ADMIN_PASSWORD`、`STUDYWELL_PORT` 后执行 `python -m uvicorn app.main:app --host 127.0.0.1 --port <端口>`；重启时保持同一 `STUDYWELL_DB_PATH` 文件与同一 `STUDYWELL_JWT_SECRET`，所有凭据运行时随机生成，不得写入仓库或文档。

---

## 四、验收结果明细

### 4.1 第一阶段独立 SQLite 数据层验收（37 项，全部通过）

`test_schema_sqlite.py`、`test_constraints.py`、`test_delete_semantics.py`、`test_stats_contract.py` 共 37 项测试全部通过（0 失败 0 跳过）：覆盖 7 张表与索引、CHECK/枚举与范围约束、两类唯一约束、外键与 `ON DELETE` 语义、删除会话级联删提醒并同时置空活动记录 `sessionId` / `reminderId`、删除单条提醒仅置空 `reminderId`、多条 `NULL reminder_id` 不冲突，以及按契约的统计口径 SQL。详见 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md) 第二节 S-01 ~ S-08。

### 4.2 第二阶段真实 HTTP 接口验收（15 项，全部通过）

| 编号 | 验收项 | 对应 pytest 用例 | 结果 | 证据摘要（里程碑组合与集成提交干净检出复跑均通过） |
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
| M-10 | 清空/重置示例与正常数据隔离 | `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **已通过** | 游客 `demo-user` 非默认设置经 `demo+clear` 保持（30/4/9/6/false/false）并经 `demo+reseed` 恢复全部默认（45/5/10/5/true/true）与 10/11/6 示例及近 7 天 6/3/2 统计；`normal-user` 数据不受影响；学生 A 非默认设置（25/3/8/4/false/false）经 `demo+clear` 保持，经 `demo+reseed` 保留正常 focus/snooze（25/3）并恢复演示字段/开关（10/5/true/true）；`normal+clear` 隔离与设置保持；非法组合 400 无改动；学生 B 越权重置 403；内置动作库不变（详见 §1.2） |
| M-11 | 服务重启后 SQLite 持久化 | `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state` | **已通过** | 同一 SQLite 文件 + 同一 JWT 密钥重建新 uvicorn 进程后：旧 Token `/auth/me` 200、重新登录成功、管理员登录与用户列表正常；设置/会话/提醒/活动/反馈及关联关系与统计完全保留；清空的 demo 保持为空不回填；重启后第二个学生旧 Token 与重新登录跨用户读写均 403、独立游客会话访问学生数据均 401，A 数据保持完整 |
| M-12 | 注册/登录/登出/凭据 | `test_phase2_auth_and_guest.py::test_register_login_me_logout_and_duplicate` | **已通过** | 注册 201 返回 user/token 并写 HttpOnly Cookie `studywell_token`、不返回密码字段；重名 409；短密码被拒；错密 401；Cookie 与 Bearer 均可访问 `/auth/me`；登出 200 清 Cookie 并回到游客态；重新登录成功 |

### 4.3 失败、跳过与未验证项

| 类别 | 数量 | 说明 |
| :--- | :--- | :--- |
| 集成提交干净检出复跑通过 | 52 | 37 项 SQLite + 15 项真实 HTTP（`52 passed in 36.93s`） |
| 里程碑组合环境复跑通过 | 52 | 37 项 SQLite + 15 项真实 HTTP（`52 passed in 37.18s`） |
| 最终实跑失败 | 0 | 无遗留实现缺陷 |
| 最终实跑跳过 | 0 | 干净集成检出直接执行全部用例，无跳过 |
| 首轮测试假设修正 | 1 | `test_reset_demo_and_normal_isolation_and_validation` 首轮失败（见 §1.2），核对契约后修正测试期望并补充断言，复跑通过；不涉及实现改动 |
| 未验证项 | 1 项 | 真实前端生产构建产物的完整浏览器交互（点击流程、localStorage 静态原型演示）不在本轮 pytest 范围内；M-01 使用临时前端 dist 夹具验证同源托管与 `/` 重定向；静态原型检查见第一轮测试说明 |
| 后续变更复跑 | 1 项 | 本报告所在收尾文档提交位于 `feat/v2-tests`；若应用实现或集成分支后续再有代码变更，需在变更后的提交上按 §3.1 命令重新复跑全套并更新本报告与验收矩阵 |

---

## 五、凭据与后续注意事项

1. 本报告、验收矩阵与运行指南不包含任何真实凭据、密码、Token、Cookie 或 JWT 密钥；测试账号、管理员账号密码与 JWT 密钥均在运行时随机生成，失败日志与断言输出经脱敏处理，临时数据库、日志与虚拟环境仅位于仓库外临时目录。
2. 本轮仅提交 `docs/v2/` 收尾更新到 `feat/v2-tests` 分支；未修改任何实现代码、未触碰 `main`、`feat/v2-fullstack`、V1 标签、GitHub Pages 与组员文件；集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452` 本身未改动（其内测试与文档来自已合入的 `051e92572ac85bacef5d104528639f7def920fe3`）。
3. 后续若需更新集成分支中的 `docs/v2/` 收尾内容，可由维护者将 `feat/v2-tests` 的文档提交合入/同步；任何进一步代码变更后须按 §3.1 干净检出复跑，失败时保留脱敏现场并如实记录，不得弱化断言或用 mock 绕过。
