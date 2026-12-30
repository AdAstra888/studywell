# StudyWell（学憩）第二阶段真实接口验收测试报告

> 报告日期：2026-12-19
>
> 当前阶段：第二阶段第一次返工独立验证完成（基于集成提交 `9a0e2dc5a434688f6fe7ba111cbf5105a597320c` 干净检出复跑通过；后续本报告所在文档提交需再次合入锁定最终 SHA，并在最终 SHA 上做最后只读复跑留档）
>
> 应用里程碑提交：`ba5e1941531999099251abea70227626c629fa15`
>
> 测试分支提交（已合入本次集成提交）：`feat/v2-tests` @ `fe9556b1d4270486e7fd7e23cff5353f941621d0`
>
> 真实 HTTP 用例提交：`feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`
>
> 当前集成验证提交：`feat/v2-fullstack` @ `9a0e2dc5a434688f6fe7ba111cbf5105a597320c`
>
> 旧基线提交（缺陷复现历史证据）：`feat/v2-fullstack` @ `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`
>
> 历史测试分支提交：`feat/v2-tests` @ `051e92572ac85bacef5d104528639f7def920fe3`；历史集成提交：`feat/v2-fullstack` @ `23557467de65ad6f29cba9fcfa0b38d275774452`
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/v2/run-and-test-guide.md`](run-and-test-guide.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)
>
> 说明：本次收尾文档更新提交位于 `feat/v2-tests` 上 `fe9556b1d4270486e7fd7e23cff5353f941621d0` 之后（完整提交 SHA 以远端分支记录为准，不在文档内反复回填自身 SHA）。

---

## 一、返工验证结论摘要

- **最终验证对象**：在仓库外临时目录干净检出 `9a0e2dc5a434688f6fe7ba111cbf5105a597320c`，核对 `git rev-parse HEAD` 完全一致；**不叠加任何外部测试文件**，直接使用提交内 `SourceCode/backend/tests/` 与 `docs/v2/`（包含实现修复提交 `9634cdd`、合入的 `fe9556b1` 测试/文档，以及更新后的 `docs/spec/data-and-api.md` §3.9/§5.4、`GET /api/v1/users/{userId}/demo-state` 与 FastAPI 托管 HTML 的 `studywell-runtime=backend` meta）。
- **实跑 A（仅 SQLite 子集，新环境只装测试依赖）**：全新临时 venv 仅安装 `SourceCode/backend/tests/requirements-test.txt`（确认 `fastapi`、`uvicorn` 均未安装），运行 4 个 SQLite 测试文件，完整输出 **`37 passed in 5.17s`**，`SQLITE_EXIT=0`，0 failed、0 skipped。
- **实跑 B（完整套件，新环境同时装应用与测试依赖）**：全新临时 venv 安装 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`，按既有方式使用 `127.0.0.1` 随机空闲端口真实 `uvicorn app.main:app` + 临时 `STUDYWELL_DB_PATH` 临时 SQLite + 随机 `STUDYWELL_JWT_SECRET` / 管理员账号密码，执行 `python -m pytest SourceCode/backend/tests -q`，完整输出 **`54 passed in 47.95s`**，`PYTEST_EXIT=0`，**54 passed / 0 failed / 0 skipped**（37 项第一阶段 SQLite + 17 项第二阶段真实 HTTP），测试后干净检出工作区保持干净。
- **修复后与旧基线对比（缺陷④）**：
  - 新集成 `9a0e2dc5...`：普通学生非默认设置（normal 25/3、demo 15/3、`reminderEnabled=false`、`soundEnabled=false`）经 `demo+clear` 后保持 25/3/15/3/false/false；经 `demo+reseed` 后实测 25/3/10/5/**false**/**false**（仅演示专属时长恢复默认，normal 与共用偏好保留）；专用 `demo-user` 经 `demo+reseed` 实测恢复 45/5/10/5/**true**/**true**。相关 2 项回归用例全部通过。
  - 旧基线 `9ba75686...`（保留的历史失败证据）：临时组合更新后测试为 **`2 failed, 52 passed in 43.11s`**（0 skipped，共 54 项），2 项失败均为普通学生 `demo+reseed` 后 `reminderEnabled` / `soundEnabled` 实际为 `true`（期望 `false`），缺陷④已在新集成中修复。
- **兼容范围与边界**：本次 pytest 结果覆盖 SQLite 数据层与真实 HTTP API（含新增跨会话空态回归 & 重置设置语义回归）。返工问题 ① PowerShell 启动脚本自动安装/失败报错、② 禁用学生旧页循环请求/单次提示/Cookie 清理、③ 新浏览器自动 POST `data/reset` 防护、④ 前端关闭提醒后实际不弹提醒、⑤ 静态/后端入口区分与失败重试仍属浏览器/脚本独立验收范围，**未由 pytest 覆盖，不得记为 pytest 通过**（详见 §1.5）。
- **仍未完成的事项**：本次收尾文档提交位于 `feat/v2-tests`（在 `fe9556b` 之后），需再次合入 `feat/v2-fullstack` 锁定最终集成 SHA 并在该最终 SHA 上做最后只读复跑留档；浏览器/脚本路径 ①~⑤ 独立验收待完成。

### 1.1 提交 SHA 清单与 docs/v2 引用核对

| 角色 | 分支 / 提交 | 完整 SHA | 说明 |
| :--- | :--- | :--- | :--- |
| 应用里程碑提交 | `feat/v2-fullstack` | `ba5e1941531999099251abea70227626c629fa15` | 后端 FastAPI/SQLite 里程碑 1 |
| 测试分支提交（本次已验证版本） | `feat/v2-tests` | `fe9556b1d4270486e7fd7e23cff5353f941621d0` | 已合入 `9a0e2dc5` 的返工测试与文档 |
| 真实 HTTP 用例提交 | `feat/v2-tests` | `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` | 重启后越权检查、日志脱敏等测试用例 |
| 测试分支历史提交 | `feat/v2-tests` | `051e92572ac85bacef5d104528639f7def920fe3` | 首次验收报告与文档提交 |
| 当前集成验证提交 | `feat/v2-fullstack` | `9a0e2dc5a434688f6fe7ba111cbf5105a597320c` | 实现修复 `9634cdd` + 合入 `fe9556b1`；本次最终验证对象 |
| 旧基线提交（历史失败证据） | `feat/v2-fullstack` | `9ba75686bf3b857d9dbdabafc517cf3271ad26ca` | 返工前集成基线，保留缺陷④失败证据 |
| 历史集成提交 | `feat/v2-fullstack` | `23557467de65ad6f29cba9fcfa0b38d275774452` | 首次集成提交 |
| 本次收尾文档更新提交 | `feat/v2-tests` | 远端分支记录（`fe9556b` 之后的提交） | 仅 docs/v2 更新，不循环回填自身 SHA |

核对结果：已逐一检查 `docs/v2/` 中所有提交 SHA 引用，均为上表列出的正确完整 SHA；未发现错误或过期 SHA 引用。

### 1.2 新契约核对与重置 / 清空语义证据（修复后实测值 vs 旧基线）

**新集成契约变更（已查看 `docs/spec/data-and-api.md` 相对 `9ba75686` 的 diff，并同步到 docs/v2）：**

- **§3.9 / §5.4 重置语义**：`demo+reseed` 对设置恢复区分账户——
  - 专用访客 `demo-user`：恢复完整 `DEFAULT_DEMO_SETTINGS`（`normalFocusMinutes=45`、`normalSnoozeMinutes=5`、`demoFocusSeconds=10`、`demoSnoozeSeconds=5`、`reminderEnabled=true`、`soundEnabled=true`）；
  - 常规注册账户（`userId != 'demo-user'`）：因单行 `user_setting` 跨模式共享，仅重置演示专属时长（`demoFocusSeconds=10`、`demoSnoozeSeconds=5`），严格保留 `normalFocusMinutes`、`normalSnoozeMinutes` 及共享偏好 `reminderEnabled`、`soundEnabled`；
  - `demo+clear`：仅删除该用户 `source='demo'` 的数据并将服务端示例数据状态持久化标记为 `cleared`，设置保持当前值，跨重启与新浏览器登录保持空态；
  - 新增 `GET /api/v1/users/{userId}/demo-state`：返回 `200` 与 `{"userId": ..., "demoDataState": "uninitialized" | "seeded" | "cleared"}`，用于区分从未初始化、已播种与主动清空；
  - FastAPI 托管的 `/studywell/` HTML 注入 `<meta name="studywell-runtime" content="backend" />`，用于前端区分静态与后端入口。
- 已核对 `docs/v2` 中重置语义、契约条款引用（§3.9、§5.4）与上述新契约一致，不引用不存在或未验证的能力；`demo-state` 与 runtime meta 的补充冒烟结果见下，仍不将其扩展宣称为浏览器路径已验证。

**修复后实测前后值 A：普通学生账号（normal 25/3、demo 15/3、关闭提醒/声音）**

| 阶段 | normalFocusMinutes | normalSnoozeMinutes | demoFocusSeconds | demoSnoozeSeconds | reminderEnabled | soundEnabled | 结果 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PUT` 非默认关闭设置 | 25 | 3 | 15 | 3 | false | false | 200 |
| `demo+clear` 后（新集成实测） | 25 | 3 | 15 | 3 | false | false | 通过：清空保持当前设置 |
| `demo+reseed` 后（新集成 `9a0e2dc5` 实测） | 25 | 3 | 10 | 5 | **false** | **false** | **通过**：仅恢复演示专属时长，保留 normal 与共用偏好 |
| `demo+reseed` 后（旧基线 `9ba75686` 实测，历史缺陷④） | 25 | 3 | 10 | 5 | **true（错误）** | **true（错误）** | **失败保留证据**：新集成已修复 |
| 同库同 JWT 重启后（新集成断言） | 25 | 3 | 10 | 5 | false | false | 通过：全新客户端登录后设置持久化保持 false |

- 原有 `test_reset_demo_and_normal_isolation_and_validation`（普通学生 normal 25/3、demo 8/4、false/false）修正后在旧基线 `9ba75686` 上因开关变为 true 失败；在新集成 `9a0e2dc5` 上 `demo+clear` 保持 25/3/8/4/false/false、`demo+reseed` 得到 25/3/10/5/false/false 并通过。

**修复后实测前后值 B：专用 `demo-user` 账号（恢复全部 `DEFAULT_DEMO_SETTINGS`）**

| 阶段 | normalFocusMinutes | normalSnoozeMinutes | demoFocusSeconds | demoSnoozeSeconds | reminderEnabled | soundEnabled | 结果 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 游客 `PUT` 非默认设置 | 30 | 4 | 9 | 6 | false | false | 200 |
| `demo+clear` 后（新集成实测） | 30 | 4 | 9 | 6 | false | false | 通过：设置保持当前值 |
| `demo+reseed` 后（新集成实测） | 45 | 5 | **10** | **5** | **true** | **true** | 通过：恢复全部默认设置（旧基线也通过） |
| 示例数据与统计 | — | — | — | — | — | — | 10 会话/11 提醒/6 活动，近 7 天 completed=6、skipped=3、snoozed=2，整体达标率 6/(6+3)≈66.7% |

**补充运行态冒烟（临时脚本，非 pytest 套件）**：在 `9a0e2dc5` 干净检出上通过临时脚本调用真实服务获得：
- 普通学生 `demo-state`：初始 `uninitialized` → `demo+clear` 后 `cleared` → 显式 `demo+reseed` 后 `seeded`（HTTP 200，`{userId, demoDataState}`）；
- `demo-user` `demo-state`：初始 `uninitialized` → `cleared` → `seeded`；
- `GET /studywell/`（临时前端 dist 夹具）：HTTP 200，HTML 中出现 `<meta name="studywell-runtime" content="backend" />`。
- 以上仅证明服务端接口/HTML 注入存在与状态取值符合新契约，不替代浏览器路径 ③/⑤ 的独立验收。

**历史修复说明保留**：首轮实跑 `51 passed, 1 failed in 37.57s`（普通学生 `demo+reseed` 误期望重置 normal 25/3）→ 核对 §3.9/§5.4 修正测试假设并补充断言 → `52 passed`；第一次返工进一步纠正共用偏好语义（普通学生保留 `reminderEnabled`/`soundEnabled=false`），在旧基线 `9ba75686` 上暴露 `2 failed, 52 passed in 43.11s`；本次新集成 `9a0e2dc5` 上修复生效，`54 passed, 0 failed, 0 skipped`。

### 1.3 旧基线 `9ba75686` vs 新集成 `9a0e2dc5` 对比

| 验证对象 | 测试范围 | 结果 | 说明 |
| :--- | :--- | :--- | :--- |
| 旧基线 `9ba75686` 临时组合（更新后测试，仅回归定位） | 54 项全套（临时叠加 tests） | **2 failed, 52 passed in 43.11s**（0 skipped） | 2 项失败均为缺陷④：普通学生 demo+reseed 后共用开关被置 true；保留为历史失败证据 |
| 旧基线 `9ba75686` 干净检出（提交内旧测试，历史记录） | 52 项旧套件 | 52 passed in 37.56s | 旧断言错误，不作为最终验收结论 |
| 新集成 `9a0e2dc5` 干净检出（仅测试依赖新环境） | SQLite 子集 37 项 | **37 passed in 5.17s**（exit 0，0 skipped） | 未安装 fastapi/uvicorn |
| 新集成 `9a0e2dc5` 干净检出（两套依赖新环境） | 全套 54 项（37 SQLite + 17 HTTP） | **54 passed in 47.95s**（exit 0，0 failed，0 skipped） | 2 项原失败回归（缺陷④）均转为通过；③ API 回归通过；未叠加外部测试文件 |

### 1.4 返工问题 ① ~ ⑤ 验证边界与当前状态

> API/pytest 通过与浏览器/脚本路径验收严格区分；以下清单明确哪些已由自动化覆盖、哪些必须由独立验收/浏览器/脚本路径验证。

| 编号 | 问题摘要 | 本轮 pytest / API 实际验证 | 独立验收/浏览器/脚本路径要求 | 当前状态 |
| :--- | :--- | :--- | :--- | :--- |
| ① | Windows PowerShell 5.1 无 dist/node_modules/.venv 运行 `SourceCode/start_local.ps1` 缺 fastapi 时提前退出，应自动安装并在真实安装失败时明确报错 | **未覆盖**：本轮未执行 PowerShell 启动脚本，pytest 不运行启动脚本 | 无 dist/node_modules/.venv 的全新 Windows PowerShell 5.1 环境运行脚本，验证自动安装与失败明确报错 | 未验证；待独立脚本路径验收，不记为 pytest 通过 |
| ② | 禁用在线学生后旧页只点一次专注触发 `ACCOUNT_DISABLED` 携旧 Cookie 循环请求与多条 403 提示；需停止重入、清除失效登录态、只提示一次、刷新不再循环 | API 层：禁用后旧 Token `/auth/me`、业务接口与登录均 403（`test_admin_manage_users_status_and_self_disable` 通过新集成）；不覆盖前端循环/提示次数/Cookie 清理 | 浏览器独立验收：禁用学生旧页点击专注，验证停止重入、仅一次提示、清除失效登录态、刷新不再循环 | API 鉴权部分通过新集成；浏览器路径未验证，待独立验收 |
| ③ | 学生清空演示后重启并在新浏览器登录，前端自动 POST `data/reset` 使演示记录复活；需区分从未初始化与主动清空、跨会话为空、仅显式重置恢复 | API 回归 `test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed` 在新集成通过；补充冒烟观察到 `demo-state` 为 `uninitialized|cleared|seeded` 且显式 reseed 恢复 10/11/6 与 66.7% | 浏览器独立验收：新浏览器登录不再自动 POST `data/reset`，前端依据服务端状态区分从未初始化与主动清空，跨会话保持空态；API 与 demo-state 通过不等于浏览器路径通过 | API 回归与 demo-state 冒烟通过；浏览器路径未验证，待独立验收 |
| ④ | 普通学生 demo 重置保留 normal 与共用偏好 false；专用 `demo-user` 恢复全部默认 | 修正与新增回归（`test_reset_demo_and_normal_isolation_and_validation`、`test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`）在新集成全部通过，实测值见 §1.2；旧基线 2 failed 保留为修复前证据 | 浏览器独立验收：普通学生关闭提醒/声音时正常专注结束不实际弹提醒；`demo-user` 重置恢复演示默认；API 断言不替代前端弹窗行为验证 | API 回归通过新集成；浏览器提醒抑制路径未验证，待独立验收 |
| ⑤ | 后端模式刷新仅阻断 health 时误进静态模式并补录报成功、恢复后看不到记录；需区分静态与后端入口，失败提示可重试不伪成功，静态独立运行 | **未由 pytest 覆盖**；补充冒烟观察到 `/studywell/` HTML 注入 `<meta name="studywell-runtime" content="backend" />`；M-01 仅验证同源入口与重定向 | 浏览器独立验收：后端模式 health 中断/恢复刷新，验证不落入静态模式、不伪成功补录、有失败提示与重试入口、恢复后记录可见；静态版 GitHub Pages 仍独立运行 | 仅 runtime meta 冒烟观察到；浏览器路径未验证，待独立验收 |

### 1.5 运行环境

| 项目 | 版本 / 说明 |
| :--- | :--- |
| 操作系统 | Windows |
| Python | 3.14.2 |
| 测试框架 | pytest 9.2.0 |
| HTTP 客户端 | httpx 0.29.0 |
| 应用依赖 | FastAPI 0.168.3、uvicorn 0.58.0、PyJWT 2.15.1、bcrypt 5.1.0、pytest 9.2.0、httpx 0.29.0 |
| 数据库 | SQLite（Python 标准库 sqlite3，临时文件） |

---

## 二、测试方法与隔离

### 2.1 干净集成提交复跑（最终验收方式）

1. 仓库外临时目录初始化临时 Git 仓库，获取 `https://github.com/AdAstra888/studywell.git` 的 `feat/v2-fullstack` 并检出 `9a0e2dc5a434688f6fe7ba111cbf5105a597320c`，核对 `git rev-parse HEAD` 一致。
2. **不叠加、不复制任何外部测试文件**，直接使用提交内 `SourceCode/backend/tests/` 与 `docs/v2/`。
3. 实跑 A：全新临时 venv 仅安装 `SourceCode/backend/tests/requirements-test.txt`（`fastapi`/`uvicorn` 未安装），运行 4 个 SQLite 测试文件。
4. 实跑 B：全新临时 venv 同时安装 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`，在检出根目录执行 `python -m pytest SourceCode/backend/tests -q`。
5. 测试运行后确认检出 `git status` 干净、实现文件零改动，临时目录清理。

### 2.2 真实服务与临时库隔离

- 每个第二阶段测试用例由 pytest 夹具独立启动真实 `uvicorn app.main:app` 子进程：工作目录 `SourceCode/backend`，仅监听 `127.0.0.1` 随机空闲端口，轮询 `GET /api/v1/health` 至就绪。
- 每个测试传入临时环境变量：`STUDYWELL_DB_PATH`（pytest `tmp_path` 下临时 SQLite）、随机 `STUDYWELL_JWT_SECRET`、`STUDYWELL_PORT`、随机 `STUDYWELL_ADMIN_USERNAME` / `STUDYWELL_ADMIN_PASSWORD`、临时前端 dist 目录 `STUDYWELL_FRONTEND_DIST`。
- 请求由 `httpx` 通过真实 HTTP 发送；不使用 mock、不使用内存假数据、不绕过鉴权、不跳过失败用例。
- 重启类用例终止首个 `uvicorn` 进程后，使用同一 SQLite 文件与同一 `STUDYWELL_JWT_SECRET` 启动新 `uvicorn` 进程验证持久化、越权与跨会话空态。
- 测试账号、管理员凭据与 JWT 密钥全部运行时随机生成；断言与启动失败信息经 `phase2_support.sanitize_sensitive_text` 脱敏；临时数据库、日志、虚拟环境均位于仓库外临时目录，未写入仓库或文档，仓库与文档不含任何真实凭据。

---

## 三、可复跑命令与真实输出

### 3.1 实跑 A：仅 SQLite 子集（只装测试依赖，新环境已验证）

在仓库根目录或干净检出根目录执行（本次在临时检出根目录执行）：

```powershell
$venv = Join-Path $env:TEMP ("studywell-sqlite-venv-" + [guid]::NewGuid().ToString("N"))
python -m venv $venv
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install -r SourceCode/backend/tests/requirements-test.txt
$env:PYTHONDONTWRITEBYTECODE = "1"
& $py -m pytest `
  SourceCode/backend/tests/test_schema_sqlite.py `
  SourceCode/backend/tests/test_constraints.py `
  SourceCode/backend/tests/test_delete_semantics.py `
  SourceCode/backend/tests/test_stats_contract.py `
  -q
```

本次实跑环境确认 `fastapi_installed= False uvicorn_installed= False`，完整真实输出：

```text
.....................................                                    [100%]
37 passed in 5.17s
```

退出码 `SQLITE_EXIT=0`；37 passed / 0 failed / 0 skipped。

### 3.2 实跑 B：最新集成提交干净检出跑全套（不叠加外部测试文件）

```powershell
# 1. 在仓库外临时目录干净检出最新集成提交（不修改现有仓库；不叠加任何外部测试文件）
$runDir = Join-Path $env:TEMP ("studywell-v2-integrated-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runDir | Out-Null
git init $runDir
git -C $runDir remote add origin https://github.com/AdAstra888/studywell.git
git -C $runDir -c http.sslBackend=openssl fetch origin feat/v2-fullstack
$integrationSha = "9a0e2dc5a434688f6fe7ba111cbf5105a597320c"   # 最终锁定集成 SHA 提供后替换
git -C $runDir checkout $integrationSha
if ((git -C $runDir rev-parse HEAD).Trim() -ne $integrationSha) { throw "集成提交不一致" }

# 2. 不复制任何外部测试文件，直接使用提交内 SourceCode/backend/tests 与 docs/v2

# 3. 创建临时虚拟环境并安装提交内应用依赖与测试依赖
$venv = "$runDir-venv"
python -m venv $venv
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install -r "$runDir\SourceCode\backend\requirements.txt" -r "$runDir\SourceCode\backend\tests\requirements-test.txt"

# 4. 运行全套测试（真实 uvicorn + 临时 SQLite + 真实 HTTP）
Set-Location $runDir
$env:PYTHONDONTWRITEBYTECODE = "1"
& $py -m pytest SourceCode/backend/tests -q
```

本次实跑完整真实输出（`9a0e2dc5a434688f6fe7ba111cbf5105a597320c`，不叠加外部测试文件）：

```text
......................................................                   [100%]
54 passed in 47.95s
```

退出码 `PYTEST_EXIT=0`；54 passed / 0 failed / 0 skipped（37 项第一阶段 SQLite + 17 项第二阶段真实 HTTP）；依赖版本 FastAPI 0.168.3、uvicorn 0.58.0、PyJWT 2.15.1、bcrypt 5.1.0、httpx 0.29.0、pytest 9.2.0、Python 3.14.2。

### 3.3 历史证据：首轮与旧基线失败记录（保留，不覆盖）

- 首轮（旧测试）：`51 passed, 1 failed in 37.57s`（普通学生 `demo+reseed` 误期望重置 normal 25/3）→ 修正测试假设并补充断言 → `52 passed`。
- 旧基线 `9ba75686` 临时组合（返工更新后 54 项测试，仅用于回归有效性证据）：`2 failed, 52 passed in 43.11s`；失败用例 `test_reset_demo_and_normal_isolation_and_validation`、`test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`，失败断言均为普通学生 `demo+reseed` 后 `reminderEnabled is False` 实际为 `True`。新集成 `9a0e2dc5` 上该 2 项已通过。

### 3.4 手动启动与重启真实服务

设置临时 `STUDYWELL_DB_PATH`、随机 `STUDYWELL_JWT_SECRET`、随机 `STUDYWELL_ADMIN_USERNAME` / `STUDYWELL_ADMIN_PASSWORD`、`STUDYWELL_PORT` 后执行 `python -m uvicorn app.main:app --host 127.0.0.1 --port <端口>`；重启时保持同一 `STUDYWELL_DB_PATH` 文件与同一 `STUDYWELL_JWT_SECRET`。所有凭据运行时随机生成，不得写入仓库或文档；完整流程见 [`docs/v2/run-and-test-guide.md`](run-and-test-guide.md) 第 3 节与第 5 节。

---

## 四、验收结果明细（基于集成提交 `9a0e2dc5` 干净检出）

### 4.1 第一阶段独立 SQLite 数据层验收（37 项，全部通过）

`test_schema_sqlite.py`、`test_constraints.py`、`test_delete_semantics.py`、`test_stats_contract.py` 共 37 项在新环境仅装测试依赖时实跑 `37 passed in 5.17s`（exit 0，0 failed，0 skipped），覆盖 7 张表与索引、CHECK/枚举与范围约束、两类唯一约束、外键与 `ON DELETE` 语义、删除会话级联删提醒并同时置空活动记录 `sessionId`/`reminderId`、删除单条提醒仅置空 `reminderId`、多条 `NULL reminder_id` 不冲突，以及统计口径 SQL。

### 4.2 第二阶段真实 HTTP 接口验收（17 项，全部通过）

| 编号 | 验收项 | 对应 pytest 用例 | 结果/证据摘要（集成 `9a0e2dc5` 干净检出） |
| :--- | :--- | :--- | :--- |
| M-01 | 游客访问与定位 | `test_phase2_auth_and_guest.py::test_health_and_guest_frontend_entry`、`test_guest_identity_and_access_boundaries` | **通过（API）**：/api/v1/health 200、/ 重定向 /studywell/、临时 dist 200、游客/已注册 401 与游客演示写入符合；补充冒烟观察到 /studywell/ HTML 含 `<meta name="studywell-runtime" content="backend" />`。⑤ 浏览器故障切换路径见 §1.4 |
| M-02 | 用户设置读写与边界 | `test_phase2_business_flows.py::test_user_setting_defaults_update_and_validation` | **通过**：默认值 45/5/10/5/true/true，合法更新 200，9 组越界/缺字段 400 且数据未改动 |
| M-03 | 动作库查询与内置动作 | `test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | **通过**：6 条内置动作字段正确，重置/清空后保持 |
| M-04 | 不同学生数据隔离 | `test_phase2_auth_and_guest.py::test_student_cross_user_access_and_data_isolation` | **通过**：A/B 双向跨用户读写 403，normal/demo 统计隔离 |
| M-05 | 学生不能调用管理接口 | `test_phase2_auth_and_guest.py::test_student_cannot_call_admin_endpoints` | **通过**：学生 403、未登录/无效 Token 401，管理数据无改动 |
| M-06 | 管理员动作与反馈流程 | `test_phase2_auth_and_guest.py::test_admin_manage_users_status_and_self_disable`、`test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_feedback_submit_validation_and_admin_management` | **通过**：用户状态/禁用旧 Token 403/自禁用 400、动作库 CRUD 与引用 409、反馈管理、无密码哈希泄露。② 浏览器旧页循环/单次提示/Cookie 路径见 §1.4 |
| M-07 | 专注计时与提醒流程 | `test_phase2_business_flows.py::test_focus_reminder_activity_flow_and_daily_stats` | **通过**：状态流转/409、accept/snooze/skip、UTC+8 3 日统计 720/1/1/1/0.5、默认 7 天与 demo 隔离 |
| M-08 | 重复提交幂等 | `test_phase2_business_flows.py::test_duplicate_submissions_are_idempotent` | **通过**：三类重复提交 200 返回原记录，列表计数不增加 |
| M-09 | 修改/删除纠错后统计重算 | `test_phase2_corrections_stats.py::test_patch_activity_validation_and_auto_title`、`test_delete_session_reminder_activity_recomputes_stats_and_nulls_links` | **通过**：completedAt 置 null 后仅 skip 时 completed=0、skipped=1，分母为 1、达标率 0.0（只有 completed+skipped=0 时分母为 0、达标率 null）；自动标题、级联置空与幂等 204 均符合 |
| M-10 | 清空/重置示例与正常数据隔离 | `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`、`test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences` | **通过（集成 `9a0e2dc5`）**：普通学生非默认关闭状态（25/3/15/3/false/false）`demo+clear` 保持、`demo+reseed` 得 25/3/10/5/false/false 并跨重启持久化；专用 `demo-user` `demo+reseed` 恢复 45/5/10/5/true/true 与 10/11/6 示例及 66.7% 统计；旧基线 `9ba75686` 2 项失败（开关 true）保留为历史缺陷证据。④ 前端实际弹提醒属浏览器路径，见 §1.4 |
| M-11 | 服务重启后 SQLite 持久化与跨会话空态 | `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state`、`test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed` | **通过（API，集成 `9a0e2dc5`）**：同库同密钥重启后旧 Token/重登录/管理员/数据/统计保持，重启后第二个学生 403 与独立游客 401；清空 demo 跨重启与全新客户端多次登录保持空态、登录不自动触发 reset/播种，从未初始化对比与显式 reseed 恢复 10/11/6 与 66.7% 符合；补充冒烟观察到 demo-state 为 uninitialized→cleared→seeded。③ 浏览器自动 POST reset 路径见 §1.4 |
| M-12 | 注册/登录/登出/凭据 | `test_phase2_auth_and_guest.py::test_register_login_me_logout_and_duplicate` | **通过**：注册 201/Cookie HttpOnly/重名 409/短密码拒绝/错密 401/登出清 Cookie/Bearer+Cookie `/auth/me` |

### 4.3 失败、跳过与未验证项

| 类别 | 数量 | 说明 |
| :--- | :--- | :--- |
| 新集成 `9a0e2dc5` 干净检出 SQLite 子集 | 37 | `37 passed in 5.17s`，exit 0，0 failed，0 skipped（仅装测试依赖，未装 fastapi/uvicorn） |
| 新集成 `9a0e2dc5` 干净检出全套 | 54 | `54 passed in 47.95s`，exit 0，0 failed，0 skipped（37 SQLite + 17 HTTP） |
| 历史旧基线 `9ba75686` 临时组合 | 54 | `2 failed, 52 passed in 43.11s`（0 skipped，缺陷④历史失败证据保留） |
| 首轮历史记录 | 51/1 → 52 | `51 passed, 1 failed` → 修正测试假设并补充断言 → `52 passed` |
| 未验证项 1 | 1 项 | 返工问题 ① PowerShell `start_local.ps1`、② 禁用旧页循环/单次提示/Cookie、③ 新浏览器自动 POST reset、④ 前端关闭提醒后不弹提醒、⑤ 静态/后端入口区分与失败重试，均需独立浏览器/脚本路径验收；本轮 pytest 与补充冒烟不能替代，不得记为通过 |
| 未验证项 2 | 1 项 | `demo-state` 与 runtime meta 仅做了临时脚本冒烟观察，未纳入 54 项 pytest 自动化断言；不影响本轮 54 项结果，但浏览器端消费这些能力的实际交互仍需独立验收 |
| 未验证项 3 | 1 项 | 本次收尾文档提交尚未合入 `feat/v2-fullstack`；需合入锁定最终集成 SHA 后在最终 SHA 上做最后只读复跑并留档 |

---

## 五、当前状态与后续步骤

1. 本次仅更新 `docs/v2/` 并推送 `feat/v2-tests`，未修改实现、前端或测试代码，未触碰 `main`、`feat/v2-fullstack`、V1 标签、GitHub Pages 与组员文件；仓库与文档不含任何真实凭据、密码、Token、Cookie 或 JWT 密钥。
2. 待本报告所在文档提交合入 `feat/v2-fullstack` 并提供最终锁定集成 SHA 后，在仓库外临时目录干净检出该最终 SHA（不叠加外部测试文件），按 §3.1/§3.2 命令做最后只读复跑并回填最终计数；若出现失败保留脱敏现场，不弱化断言、不使用 mock 绕过。
3. 浏览器/脚本路径 ①~⑤ 由独立验收负责，验收结论与本报告 pytest 结果分别记录，不混写为通过。
