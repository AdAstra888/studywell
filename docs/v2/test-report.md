# StudyWell（学憩）第二阶段真实接口验收测试报告

> 报告日期：2026-12-19
>
> 当前阶段：第二阶段第一次返工（测试断言修正、回归补充与文档修正；最终验收待新修复集成提交干净检出复跑）
>
> 应用里程碑提交：`ba5e1941531999099251abea70227626c629fa15`
>
> 测试分支基线提交：`feat/v2-tests` @ `060a414e1d6da14b7e22380d37a858d102284760`
>
> 真实 HTTP 用例提交：`feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`
>
> 当前集成基线（本次基线差异验证对象）：`feat/v2-fullstack` @ `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`
>
> 历史集成提交：`feat/v2-fullstack` @ `23557467de65ad6f29cba9fcfa0b38d275774452`
>
> 新实现修复集成提交 SHA：待提供后按干净检出流程复跑并回填最终计数
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/v2/run-and-test-guide.md`](run-and-test-guide.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)
>
> 说明：本次返工修改与文档更新提交位于 `feat/v2-tests` 上 `060a414e1d6da14b7e22380d37a858d102284760` 之后的提交（完整提交 SHA 以远端分支记录为准，不在文档内反复回填自身 SHA）。

---

## 一、返工阶段结论摘要

- **返工测试总数变化**：更新后共 **54 项**测试 = 37 项第一阶段 SQLite 数据层测试 + 17 项第二阶段真实 HTTP 接口测试（原 15 项 + 新增 2 项回归；同时修正原有重置用例断言）。
- **第一阶段 SQLite 子集新环境验证（仅安装测试依赖）**：在仓库外全新临时 venv 只安装 `SourceCode/backend/tests/requirements-test.txt`（确认未安装 `fastapi`/`uvicorn`），按运行测试指南 4.2 命令运行 4 个 SQLite 测试文件，完整输出为 `37 passed in 5.29s`（0 failed、0 skipped）。
- **旧集成基线 9ba75686 临时组合基线差异验证**：在仓库外临时目录干净检出当前集成基线 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`，仅临时叠加更新后的 `SourceCode/backend/tests/`（不修改实现，仅用于验证回归有效性，不作为最终验收），执行 `python -m pytest SourceCode/backend/tests -q`，完整输出为 **`2 failed, 52 passed in 43.11s`**（0 skipped，共 54 项）。
  - 2 项失败均为缺陷④：普通学生账号 `demo+reseed` 后 `reminderEnabled` / `soundEnabled` 被置为 `True`，断言期望保持 `False`；涉及用例：
    - `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`（原有重置用例，已修正共用开关断言）
    - `test_phase2_reset_persistence.py::test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`（新增非默认关闭状态回归）
  - 新增跨会话空态回归 `test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed` 在旧基线上 API 路径通过（旧后端本身不会在登录时自动播种；缺陷③实际位于前端新浏览器自动 POST `data/reset` 路径，需浏览器独立验收，见 §1.4）。
  - 其余旧用例 51 项（37 SQLite + 14 原 HTTP）通过；原 HTTP 用例中被修正的 1 项与新增 1 项回归失败。
- **历史基线记录（返工更新前旧测试，仅作历史参考，不作为返工后最终结论）**：旧集成 `23557467...` 干净检出曾为 `52 passed in 36.93s`；当前基线 `9ba75686...` 干净检出（提交内旧测试）为 `52 passed in 37.56s`。由于旧断言错误地把普通学生共用开关恢复 `true` 当作预期，**不得**再以旧的 `52 passed` 作为最终验收结论。
- **最终结论状态**：**尚未最终通过**。需等待新实现修复集成提交 SHA 提供后，在仓库外临时目录干净检出该集成提交（**不叠加任何外部测试文件**），按运行测试指南 4.3/5.2 命令复跑全套，按真实结果回填最终计数（预期修复后 54 项全部通过，但需以实跑为准，不预先编造）。

### 1.1 提交 SHA 清单与 docs/v2 引用核对

| 角色 | 分支 / 提交 | 完整 SHA | 说明 |
| :--- | :--- | :--- | :--- |
| 应用里程碑提交 | `feat/v2-fullstack` | `ba5e1941531999099251abea70227626c629fa15` | 后端 FastAPI/SQLite 里程碑 1 |
| 测试分支基线提交 | `feat/v2-tests` | `060a414e1d6da14b7e22380d37a858d102284760` | 本次返工修改前基线 |
| 真实 HTTP 用例提交 | `feat/v2-tests` | `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` | 包含重启后越权检查、日志脱敏等测试用例 |
| 当前集成基线 | `feat/v2-fullstack` | `9ba75686bf3b857d9dbdabafc517cf3271ad26ca` | 已合入 `060a414` 的集成提交；本次基线差异验证对象 |
| 历史集成提交 | `feat/v2-fullstack` | `23557467de65ad6f29cba9fcfa0b38d275774452` | 已合入 `051e925` 的历史集成提交 |
| 新实现修复集成提交 | `feat/v2-fullstack` | 待提供 | 取得后按干净检出流程复跑并回填，不在文档中编造 |

核对结果：已逐一检查 `docs/v2/` 中所有提交 SHA 引用，均为上表列出的正确完整 SHA（测试分支基线已更新为 `060a414e1d6da14b7e22380d37a858d102284760`，当前集成基线为 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`），未发现错误 SHA 引用；新修复集成 SHA 待提供后补入。

### 1.2 重置 / 清空设置语义修正与证据（契约条款与前后值）

**背景与修正：** 此前测试与报告曾错误断言普通学生 `demo+reseed` 后 `reminderEnabled` / `soundEnabled` 恢复为 `true`。核对契约与返工要求后确认正确语义为：

- [`docs/spec/data-and-api.md`](../spec/data-and-api.md) **§3.9** `POST /api/v1/users/{userId}/data/reset`：
  - `demo` + `reseed`：“仅删除并重建该用户 `source='demo'` 的示例数据（恢复为与 `INITIAL_DEMO_*` 等价的近 7 天数据），同时将设置恢复为 `DEFAULT_DEMO_SETTINGS`；**不影响** `normal` 数据”。
  - `demo` + `clear`：“仅删除该用户 `source='demo'` 的会话、提醒、活动记录、反馈，不重新播种，返回空数据集（设置保持当前值）；**不影响** `normal` 数据”。
  - `normal` + `clear`：“仅删除该用户 `source='normal'` 的会话、提醒、活动记录、反馈（设置保持当前值）；**不影响** `demo` 数据”。
- [`docs/spec/data-and-api.md`](../spec/data-and-api.md) **§5.4** 独立重置与清空机制：
  - “重置示例数据”行：演示设置恢复为 `DEFAULT_DEMO_SETTINGS`，且“绝对不影响 `studywell_user_v1_*` 全部数据；内置动作库；正常模式当前设置与记录”。
  - “清空示例数据”与“清空正常记录”行：仅将该来源记录写为空，设置保持当前值。
- 数据库 `user_setting` 为每用户单行同时保存正常模式字段（`normalFocusMinutes`、`normalSnoozeMinutes`）、演示专属时长（`demoFocusSeconds`、`demoSnoozeSeconds`）以及共用偏好开关（`reminderEnabled`、`soundEnabled`）。因此：
  - **普通学生账号**执行 `demo+clear`：全部设置保持当前值；执行 `demo+reseed`：仅演示专属时长恢复默认（`demoFocusSeconds=10`、`demoSnoozeSeconds=5`），**保留** normal 设置（如非默认 25/3）与共用偏好（如 `reminderEnabled=false`、`soundEnabled=false` 保持 `false`）。
  - **专用 `demo-user` 账号**执行 `demo+reseed`：恢复全部 `DEFAULT_DEMO_SETTINGS`（45/5/10/5/true/true）与示例数据 10 会话/11 提醒/6 活动。
- 修正内容（未弱化断言、未改实现）：
  - 修正 `test_reset_demo_and_normal_isolation_and_validation` 中普通学生 `demo+reseed` 后的断言为 `reminderEnabled is False`、`soundEnabled is False`（保留 normal `25/3` 与 `demoFocusSeconds=10`、`demoSnoozeSeconds=5` 断言）；保留 `demo-user` 恢复全部默认 `45/5/10/5/true/true` 断言。
  - 新增 `test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`：普通学生设置 non-default 关闭状态（normal 25/3、demo 15/3、`reminderEnabled=false`、`soundEnabled=false`）后，覆盖 `demo+clear` 与 `demo+reseed`，并重启同一 SQLite 验证设置持久化为 25/3/10/5/false/false。
  - 保留并校验原有 51 passed/1 failed → 修正测试假设并补充断言 → 52 passed 的历史记录；本次进一步纠正共用偏好语义并在旧基线 9ba75686 上暴露 2 项失败，证明回归有效性。

**实测前后值 A：普通学生账号（非默认关闭状态，`demo+clear` / `demo+reseed`）**

| 阶段 | normalFocusMinutes | normalSnoozeMinutes | demoFocusSeconds | demoSnoozeSeconds | reminderEnabled | soundEnabled | 结果/说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `PUT` 非默认设置（新增回归用例） | 25 | 3 | 15 | 3 | false | false | 初始设置 200，查询一致 |
| `demo+clear` 后 | 25 | 3 | 15 | 3 | false | false | 通过：清空仅清 demo 数据，设置全部保持当前值 |
| `demo+reseed` 契约期望（新实现待复跑） | 25 | 3 | 10 | 5 | **false** | **false** | 应保留 normal 与共用偏好 false，仅恢复演示专属时长 |
| `demo+reseed` 旧基线 9ba75686 实测 | 25 | 3 | 10 | 5 | **true（错误）** | **true（错误）** | 失败：断言 `reminderEnabled is False` 实际为 `True`（缺陷④） |
| 重启后契约期望（新实现待复跑） | 25 | 3 | 10 | 5 | false | false | 同库同 JWT 重启并全新客户端登录后设置持久化保持 false |

原有 `test_reset_demo_and_normal_isolation_and_validation` 中普通学生非默认值（normal 25/3、demo 8/4、false/false）实测同样为：`demo+clear` 保持 25/3/8/4/false/false；`demo+reseed` 旧基线下 normal 25/3 与 demo 10/5 正确，但两个开关变为 true 触发失败（`assert setting_after_reseed["reminderEnabled"] is False`，`assert True is False`）。

**实测前后值 B：专用 `demo-user` 账号（恢复全部 `DEFAULT_DEMO_SETTINGS`）**

| 阶段 | normalFocusMinutes | normalSnoozeMinutes | demoFocusSeconds | demoSnoozeSeconds | reminderEnabled | soundEnabled | 结果/说明 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 游客 `PUT` 非默认设置 | 30 | 4 | 9 | 6 | false | false | 200 |
| `demo+clear` 后 | 30 | 4 | 9 | 6 | false | false | 通过：清空保持当前设置 |
| `demo+reseed` 后 | 45 | 5 | **10** | **5** | **true** | **true** | 通过（旧基线 9ba75686 也通过）：恢复全部默认值 |
| 示例数据与统计 | — | — | — | — | — | — | 通过：10 会话/11 提醒/6 活动，近 7 天 completed=6、skipped=3、snoozed=2，整体达标率 6/(6+3)≈66.7% |

### 1.3 基线 9ba75686 差异明细（更新后 54 项测试临时组合验证）

验证方式：仓库外临时目录干净检出 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`，**仅临时复制更新后的 `SourceCode/backend/tests/`**（不修改任何实现文件，仅用于回归有效性定位），使用同时安装两套依赖的临时 venv 执行 `python -m pytest SourceCode/backend/tests -q`。

| 测试类别 | 数量 | 基线 9ba75686 临时组合结果 | 说明 |
| :--- | :--- | :--- | :--- |
| 第一阶段 SQLite 子集（`test_schema_sqlite.py` 等 4 文件） | 37 | 37 passed | 另在仅装测试依赖的全新 venv 中独立验证 `37 passed in 5.29s` |
| 原有第二阶段 HTTP 用例（重置用例已修正断言） | 15 | 14 passed / 1 failed | 失败 `test_reset_demo_and_normal_isolation_and_validation`（缺陷④：开关应 false 实际 true） |
| 新增第二阶段回归用例 | 2 | 1 passed / 1 failed | 失败 `test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`（缺陷④）；通过 `test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed`（API 路径；③ 浏览器路径见 §1.4） |
| **合计** | **54** | **52 passed / 2 failed / 0 skipped（43.11s）** | 0 跳过；失败均为缺陷④；最终修复集成复跑待新 SHA |

结论：
- 更新后新增/修正的回归在旧基线 9ba75686 上暴露缺陷④（2 项失败），断言未被弱化，旧的通过结果不再沿用；
- 缺陷③的 API 回归用例在旧基线通过，原因是旧后端接口本身不会在登录时自动播种；该问题的实际触发点在浏览器/前端新会话自动 POST `data/reset`，因此不能以 API 通过宣称浏览器路径通过，已列入 §1.4 独立验收；
- 其余未受影响旧用例在旧基线仍全部通过；最终必须以新修复集成提交干净检出全套复跑结果为准。

### 1.4 返工问题 ① ~ ⑤ 浏览器/脚本路径与当前验证边界

> 以下逐项说明本仓库 pytest 实际覆盖内容与必须由独立验收/浏览器/脚本路径验证的内容；API 用例通过不得替代浏览器/脚本验收。

| 编号 | 问题摘要 | 本仓库 pytest / API 实际验证证据 | 必须由独立验收/浏览器/脚本路径验证的内容 | 当前状态 |
| :--- | :--- | :--- | :--- | :--- |
| ① | Windows PowerShell 5.1 无 dist/node_modules/.venv 运行 `SourceCode/start_local.ps1` 缺 fastapi 时提前退出，应自动安装并在真实安装失败时明确报错 | **未覆盖**：本分支测试不运行启动脚本，本次返工未执行该脚本路径验证 | 在无 dist/node_modules/.venv 的全新 Windows PowerShell 5.1 环境运行脚本，验证自动安装成功与失败明确报错 | 未验证；待修复实现后的脚本路径独立验收，不记为 pytest 通过 |
| ② | 禁用在线学生后旧页只点一次专注，`ACCOUNT_DISABLED` 触发携旧 Cookie 循环请求与 13 条 403 提示；需停止重入、清除失效登录态、仅提示一次、刷新不再循环 | 仅 API 层：禁用后旧 Token `/auth/me`、业务接口与登录均返回 `403`（`test_admin_manage_users_status_and_self_disable`，基线通过）；不覆盖前端循环/提示/Cookie 清理 | 浏览器独立验收：禁用学生旧页点击专注，验证不再循环请求、仅 1 次提示、清除失效登录态、刷新不再循环 | API 鉴权部分已通过旧基线；浏览器路径未验证，待独立验收 |
| ③ | 学生清空演示后重启并在新浏览器登录，前端自动 POST `data/reset` 使 6 条演示记录复活；需区分从未初始化与主动清空、跨会话为空、仅显式重置恢复 | 新增 `test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed`（清空→重启→全新客户端多次登录→sessions/reminders/activities 空、stats 0/null、从未初始化对比、显式 `demo+reseed` 恢复 10/11/6 与 66.7%）；在旧基线 9ba75686 临时组合下通过 | 浏览器独立验收：新浏览器登录不自动 POST `data/reset`、区分从未初始化与主动清空、跨会话保持空态；API 回归通过不代表浏览器路径通过 | API 回归通过旧基线；浏览器路径未验证，待独立验收 |
| ④ | 普通学生 demo 重置应仅重置演示专属时长，保留 normal 与共用偏好（`reminderEnabled`/`soundEnabled=false`）；专用 `demo-user` 恢复全部默认 | 修正原有重置用例并新增非默认关闭状态回归 + 重启持久化断言（见 §1.2/§1.3）；旧基线 9ba75686 上 2 项失败暴露开关被置 true 的缺陷 | 浏览器独立验收：普通学生关闭提醒/声音时正常专注结束不实际弹提醒；`demo-user` 重置恢复演示默认；API 断言不替代前端弹窗行为验证 | API 回归已暴露旧基线缺陷（2 failed）；待新修复集成复跑；浏览器提醒抑制路径未验证 |
| ⑤ | 后端模式刷新仅阻断 health 时误进静态模式并补录报成功、恢复后看不到记录；需区分静态与后端入口，失败提示可重试不伪成功，静态独立运行 | **未覆盖**：M-01 仅验证同源 `/studywell/` 托管、`/` 重定向与临时前端 dist 夹具 | 浏览器独立验收：后端模式 health 中断/恢复时刷新，验证不落入静态模式、不伪成功、有失败提示与重试、恢复后记录可见；静态版仍独立运行 | 未验证；待浏览器独立验收，不记为 pytest 通过 |

---

## 二、测试方法与运行环境

### 2.1 干净集成提交复跑方法（最终验收）

1. 在仓库外临时目录初始化临时 Git 仓库，从 `https://github.com/AdAstra888/studywell.git` 获取 `feat/v2-fullstack` 并检出最新集成提交（当前基线 `9ba75686...`；新修复集成 SHA 待提供后替换），核对 `git rev-parse HEAD` 一致。
2. **不叠加、不复制任何外部测试文件**，直接使用该集成提交内现有的 `SourceCode/backend/tests/` 与 `docs/v2/`。
3. 创建临时虚拟环境，安装提交内 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`，执行 `python -m pytest SourceCode/backend/tests -q`。
4. 测试结束后确认检出工作区干净、实现文件零改动；临时目录清理。

### 2.2 SQLite 子集新环境验证方法

创建全新临时 venv，仅安装 `SourceCode/backend/tests/requirements-test.txt`（不安装 `SourceCode/backend/requirements.txt`，确认 `fastapi`/`uvicorn` 不存在），运行 `test_schema_sqlite.py`、`test_constraints.py`、`test_delete_semantics.py`、`test_stats_contract.py` 四个文件，不写仓库文件。实测 `37 passed in 5.29s`。

### 2.3 基线差异临时组合验证方法（仅回归定位，不是最终验收）

仓库外临时目录干净检出旧集成 `9ba75686...`，仅临时复制更新后的 `SourceCode/backend/tests/` 覆盖测试目录（不改实现），在同时安装两套依赖的临时 venv 中执行全套。实测 `2 failed, 52 passed in 43.11s`；该方式仅用于证明新增回归在旧实现上暴露缺陷④，最终验收必须使用新修复集成提交干净检出。

### 2.4 真实服务与临时库隔离

- 每个第二阶段测试用例由 pytest 夹具独立启动真实 `uvicorn app.main:app` 子进程：工作目录 `SourceCode/backend`，仅监听 `127.0.0.1` 随机空闲端口，轮询 `GET /api/v1/health` 至就绪。
- 每个测试传入临时环境变量：`STUDYWELL_DB_PATH`（pytest `tmp_path` 下 SQLite 文件）、随机 `STUDYWELL_JWT_SECRET`、`STUDYWELL_PORT`、随机 `STUDYWELL_ADMIN_USERNAME` / `STUDYWELL_ADMIN_PASSWORD`、临时前端 dist 目录 `STUDYWELL_FRONTEND_DIST`。
- 所有请求由 `httpx` 通过真实 HTTP 发出；不使用 mock、不使用内存假数据、不绕过鉴权、不跳过失败用例。
- 重启类用例终止首个 `uvicorn` 进程后，使用同一 SQLite 文件与同一 `STUDYWELL_JWT_SECRET` 启动新 `uvicorn` 进程验证持久化与越权边界；跨会话空态回归额外使用全新无 Cookie/Token 的 HTTP 客户端重新登录验证。
- 测试账号、管理员凭据、JWT 密钥全部运行时随机生成；断言与启动失败信息经 `phase2_support.sanitize_sensitive_text` 脱敏，对 Authorization、Cookie、`studywell_token`、Bearer Token、password/token/secret 字段与用户名做 `<REDACTED>` 处理；临时数据库、服务日志、虚拟环境全部位于仓库外临时目录，不写入仓库或文档。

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

### 3.1 最终推荐：最新集成提交干净检出跑全套（不叠加外部测试文件）

```powershell
# 1. 在仓库外临时目录干净检出最新集成提交（不修改现有仓库；不叠加任何外部测试文件）
$runDir = Join-Path $env:TEMP ("studywell-v2-integrated-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runDir | Out-Null
git init $runDir
git -C $runDir remote add origin https://github.com/AdAstra888/studywell.git
git -C $runDir -c http.sslBackend=openssl fetch origin feat/v2-fullstack
$integrationSha = "9ba75686bf3b857d9dbdabafc517cf3271ad26ca"   # 新修复集成提交提供后替换为最新 SHA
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

当前基线 `9ba75686` 干净检出（提交内旧测试）历史输出为 `52 passed in 37.56s`；新修复集成提交提供后按同一命令复跑更新后 54 项测试并回填真实输出。

### 3.2 仅运行第一阶段 SQLite 子集（只安装测试依赖，新环境已验证）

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

本次在新临时 venv 仅装 `tests/requirements-test.txt`（确认未安装 fastapi/uvicorn）实跑输出：

```text
.....................................                                    [100%]
37 passed in 5.29s
```

### 3.3 基线 9ba75686 临时组合差异验证（仅回归有效性，不是最终验收）

在仓库外临时目录干净检出 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`，仅临时将 `feat/v2-tests` 当前 `SourceCode/backend/tests/` 复制到检出的 `SourceCode/backend/tests/`，安装 `requirements.txt` 与 `tests/requirements-test.txt` 后执行 `python -m pytest SourceCode/backend/tests -q`。本次实跑完整结果摘要：

```text
FAILED SourceCode/backend/tests/test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation
FAILED SourceCode/backend/tests/test_phase2_reset_persistence.py::test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences
2 failed, 52 passed in 43.11s
```

失败断言均为普通学生 `demo+reseed` 后 `reminderEnabled is False` 实际为 `True`（缺陷④）；该结果不作为最终验收通过依据。

### 3.4 手动启动与重启真实服务

设置临时 `STUDYWELL_DB_PATH`、随机 `STUDYWELL_JWT_SECRET`、随机 `STUDYWELL_ADMIN_USERNAME` / `STUDYWELL_ADMIN_PASSWORD`、`STUDYWELL_PORT` 后执行 `python -m uvicorn app.main:app --host 127.0.0.1 --port <端口>`；重启时保持同一 `STUDYWELL_DB_PATH` 文件与同一 `STUDYWELL_JWT_SECRET`。所有凭据运行时随机生成，不得写入仓库或文档，详细流程见 [`docs/v2/run-and-test-guide.md`](run-and-test-guide.md) 第 3 节与第 5 节。

---

## 四、验收结果明细

### 4.1 第一阶段独立 SQLite 数据层验收（37 项，全部通过）

`test_schema_sqlite.py`、`test_constraints.py`、`test_delete_semantics.py`、`test_stats_contract.py` 共 37 项测试在新环境仅安装测试依赖情况下全部通过（`37 passed in 5.29s`，0 failed 0 skipped）：覆盖 7 张表与索引、CHECK/枚举与范围约束、两类唯一约束、外键与 `ON DELETE` 语义、删除会话级联删提醒并同时置空活动记录 `sessionId`/`reminderId`、删除单条提醒仅置空 `reminderId`、多条 `NULL reminder_id` 不冲突，以及按契约的统计口径 SQL。详见 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md) 第二节 S-01 ~ S-08。

### 4.2 第二阶段真实 HTTP 接口验收（更新后 17 项）

| 编号 | 验收项 | 对应 pytest 用例 | 当前结果/证据摘要 |
| :--- | :--- | :--- | :--- |
| M-01 | 游客访问与定位 | `test_phase2_auth_and_guest.py::test_health_and_guest_frontend_entry`、`test_guest_identity_and_access_boundaries` | API 在基线 9ba75686 通过；/api/v1/health 200、/ 重定向 /studywell/、临时 dist 200、游客/已注册 401 与游客演示写入符合。⑤ 静态/后端入口与失败重试属浏览器路径，见 §1.4 |
| M-02 | 用户设置读写与边界 | `test_phase2_business_flows.py::test_user_setting_defaults_update_and_validation` | API 在基线 9ba75686 通过；默认值 45/5/10/5/true/true，合法更新 200，9 组非法入参 400 且未改动 |
| M-03 | 动作库查询与内置动作 | `test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation` | API 在基线 9ba75686 通过；内置 6 条动作字段正确，重置/清空后保持 |
| M-04 | 不同学生数据隔离 | `test_phase2_auth_and_guest.py::test_student_cross_user_access_and_data_isolation` | API 在基线 9ba75686 通过；A/B 双向跨用户读写 403，normal/demo 统计隔离 |
| M-05 | 学生不能调用管理接口 | `test_phase2_auth_and_guest.py::test_student_cannot_call_admin_endpoints` | API 在基线 9ba75686 通过；学生 403、未登录/无效 Token 401，管理数据无改动 |
| M-06 | 管理员动作与反馈流程 | `test_phase2_auth_and_guest.py::test_admin_manage_users_status_and_self_disable`、`test_phase2_admin_and_feedback.py::test_exercises_builtin_and_admin_crud_restrict_delete`、`test_feedback_submit_validation_and_admin_management` | API 在基线 9ba75686 通过；用户状态/禁用旧 Token 403/自禁用 400、动作库 CRUD 与引用 409、反馈管理、无密码哈希泄露。② 旧页循环/单次提示/Cookie 清理属浏览器路径，见 §1.4 |
| M-07 | 专注计时与提醒流程 | `test_phase2_business_flows.py::test_focus_reminder_activity_flow_and_daily_stats` | API 在基线 9ba75686 通过；状态流转/409、accept/snooze/skip、UTC+8 3 日统计 720/1/1/1/0.5、默认 7 天与 demo 隔离 |
| M-08 | 重复提交幂等 | `test_phase2_business_flows.py::test_duplicate_submissions_are_idempotent` | API 在基线 9ba75686 通过；三类重复提交 200 返回原记录、列表计数不变 |
| M-09 | 修改/删除纠错后统计重算 | `test_phase2_corrections_stats.py::test_patch_activity_validation_and_auto_title`、`test_delete_session_reminder_activity_recomputes_stats_and_nulls_links` | API 在基线 9ba75686 通过；completedAt 置 null 后仅 skip 时 completed=0、skipped=1，分母为 1、达标率 0.0（只有 completed+skipped=0 时分母为 0、达标率 null）；自动标题、级联置空与幂等 204 均符合 |
| M-10 | 清空/重置示例与正常数据隔离 | `test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation`、`test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences` | **未通过（旧基线 9ba75686，缺陷④）**：2 项失败均因普通学生 demo+reseed 后 reminderEnabled/soundEnabled 被置 true（期望 false）；demo-user 恢复全部默认与普通学生 normal 25/3 保留通过；待新修复集成复跑。④ 前端实际弹提醒属浏览器路径，见 §1.4 |
| M-11 | 服务重启后 SQLite 持久化与跨会话空态 | `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state`、`test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed` | API 在基线 9ba75686 通过；同库重启、旧 Token/重新登录/管理员/数据/统计保持，清空 demo 跨重启与全新客户端登录不复活，从未初始化对比与显式 reseed 恢复 10/11/6 与 66.7% 符合。③ 新浏览器前端自动 POST reset 属浏览器路径，见 §1.4 |
| M-12 | 注册/登录/登出/凭据 | `test_phase2_auth_and_guest.py::test_register_login_me_logout_and_duplicate` | API 在基线 9ba75686 通过；注册 201/Cookie HttpOnly/重名 409/短密码拒绝/错密 401/登出清 Cookie/Bearer+Cookie `/auth/me` |

### 4.3 失败、跳过与未验证项

| 类别 | 数量 | 说明 |
| :--- | :--- | :--- |
| 返工阶段 SQLite 子集新环境验证通过 | 37 | 仅安装 `tests/requirements-test.txt`，`37 passed in 5.29s` |
| 基线 9ba75686 临时组合通过 | 52 | 37 SQLite + 14 原 HTTP + 1 新增 API 回归 |
| 基线 9ba75686 临时组合失败 | 2 | 均为缺陷④：普通学生 demo+reseed 后共用开关被置 true（期望 false）；见 3.3 |
| 基线 9ba75686 临时组合跳过 | 0 | 0 skipped |
| 未验证项 1 | 1 项 | 新实现修复集成提交（SHA 待提供）的干净检出全套复跑与最终 54 项通过计数尚未执行，需集成后复跑并回填 |
| 未验证项 2 | 1 项 | 返工问题 ① PowerShell 启动脚本自动安装/失败报错、② 禁用学生旧页循环/单次提示/Cookie 修复、③ 新浏览器登录自动 reset 防护、④ 前端关闭提醒后实际不弹提醒、⑤ 静态与后端入口区分及失败重试，均属浏览器/脚本独立验收，本轮 pytest 未覆盖，不得记为通过 |
| 历史测试假设修正记录 | 1 项 | 首轮 51 passed/1 failed → 修正测试假设并补充断言 → 52 passed（历史）；本次进一步修正普通学生共用偏好语义并新增回归，旧基线 9ba75686 上 2 failed 暴露缺陷④ |

---

## 五、当前状态与后续步骤

1. 本次仅修改 `SourceCode/backend/tests/` 与 `docs/v2/` 并推送 `feat/v2-tests`，未修改任何实现或前端代码，未触碰 `main`、`feat/v2-fullstack`、V1 标签、GitHub Pages 与组员文件。
2. 待取得新实现修复集成提交 SHA 后，在仓库外临时目录干净检出该提交（不叠加外部测试文件），按 §3.1 命令复跑全套 54 项测试，按真实结果显示通过/失败/跳过数量与原因，并更新本报告、验收矩阵与运行指南；若失败保留脱敏现场，不弱化断言、不使用 mock 绕过。
3. `docs/v2/` 与仓库内不得写入任何真实凭据、密码、Token、Cookie 或 JWT 密钥；现有测试账号与凭据均运行时随机生成且失败信息已脱敏。
