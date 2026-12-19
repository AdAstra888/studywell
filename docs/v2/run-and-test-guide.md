# StudyWell（学憩）第二阶段运行与测试指南（初版）

> 文档状态：已实跑并完成集成复跑（应用里程碑 `feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15`；测试分支提交 `feat/v2-tests` @ `051e92572ac85bacef5d104528639f7def920fe3`；真实 HTTP 用例提交 `6d5ffea6732378911ecfe18b9d788d16fd6f17d0`；集成提交 `feat/v2-fullstack` @ `23557467de65ad6f29cba9fcfa0b38d275774452`）。集成提交干净检出（不叠加外部测试文件）复跑 **52 passed, 0 failed, 0 skipped**（`52 passed in 36.93s`），里程碑组合环境复跑 52 passed（37.18s）；详见 [`docs/v2/test-report.md`](test-report.md)）
>
> 适用对象：需要运行 StudyWell（学憩）原型或全栈版、执行独立验收测试的开发与测试人员
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)

---

## 一、两种运行形态的区别

StudyWell（学憩）当前存在两种形态，二者的启动方式、适用场景与数据边界完全不同，请先确认需要运行哪一种：

| 对比项 | 静态原型（GitHub Pages 在线版） | 全栈版（FastAPI + SQLite 临时库 + 登录/角色/管理端） |
| :--- | :--- | :--- |
| 访问入口 | 在线：<https://adastra888.github.io/studywell/>（免登录直开）；或本地 Vite 开发/预览服务 | 本机启动 FastAPI 后访问同源前端 `http://127.0.0.1:8000/studywell/`（`/` 跳转 `/studywell/`），API 前缀 `/api/v1/...`，健康检查 `GET /api/v1/health` |
| 路由方式 | Hash 路由（`createWebHashHistory`）：`#/`、`#/exercises`、`#/records`、`#/settings`；GitHub Pages 子路径 `/studywell/` 下任意页面刷新不出现 404 | 同源托管前端，入口路径 `/studywell/`（前端 hash 路由）；具体构建产物路径可用 `STUDYWELL_FRONTEND_DIST` 指定 |
| 数据存储 | 浏览器 `localStorage`，无后端数据库：演示示例数据使用 `studywell_demo_v1_*`，正常记录使用 `studywell_user_v1_*`，前缀隔离 | 服务端 SQLite 数据库 + 登录会话/角色；测试时必须指向**临时 SQLite 文件**，不得写入仓库或使用真实个人数据 |
| 登录与角色 | 无登录、无用户体系；通过「演示模式 / 正常模式」切换数据前缀 | 游客（仅可访问 `demo-user`、`normal-user`、`guest-*`）、学生（仅可访问本人 `userId`）、管理员（环境变量自动创建或 CLI/脚本初始化）；bcrypt + PyJWT HS256，支持 Bearer Token 与 HttpOnly Cookie `studywell_token` |
| 管理端 | 无管理端 | 接口包括 `/api/v1/admin/users`、`/api/v1/admin/users/{userId}/status`、`/api/v1/admin/exercises`（增改删）、`/api/v1/admin/feedbacks`（查删） |
| 适用场景 | 公开在线体验、界面走查、第一轮原型演示、不依赖后端的静态展示 | 第二阶段全栈验收、真实 HTTP 接口测试、多学生数据隔离、管理端与反馈流程、SQLite 持久化与重启验证 |
| 数据边界 | 仅存在于当前浏览器；换设备、换浏览器或无痕窗口关闭后数据不保留；仅操作本地存储，不访问服务端 | 多用户服务端数据隔离；重启后数据应保持；测试结束清理临时数据库与临时目录 |
| 版本标识 | 可复测标签 `v1.0-proto-r2`（保留首版标签 `v1.0-proto-r1`） | 全栈实现分支 `feat/v2-fullstack`（验收时记录明确 commit SHA） |

> 注意：静态原型的「演示 / 正常」隔离是**浏览器本地存储前缀隔离**；全栈版的「多学生 + 演示/正常」隔离是**服务端鉴权 + 数据库按用户和 `source` 过滤**。两者不可互相替代，静态原型的结果不能作为全栈接口验收证据。

---

## 二、静态原型（GitHub Pages 在线版）启动与使用

### 2.1 在线访问（免登录）

- 入口：<https://adastra888.github.io/studywell/>
- 常用页面（Hash 路由）：
  - `https://adastra888.github.io/studywell/#/`：专注与提醒
  - `https://adastra888.github.io/studywell/#/exercises`：微运动指导
  - `https://adastra888.github.io/studywell/#/records`：记录与看板
  - `https://adastra888.github.io/studywell/#/settings`：模式与设置
- 默认处于演示模式（全链路加速：专注 10 秒、延后 5 秒、微运动 5 秒），数据保存在浏览器 `localStorage` 的 `studywell_demo_v1_*`；切换正常模式后使用 `studywell_user_v1_*`，两者互不影响。
- 在「记录与看板」页执行「清空示例数据」后，空数组会持久化保存，刷新页面仍保持空态；「重置示例数据」仅恢复演示示例数据（近 7 天示例，整体达标率基准 66.7%），不影响正常记录。
- 更详细的第一轮演示脚本与边界检查见 [`docs/第一轮测试与演示说明.md`](../第一轮测试与演示说明.md)。

### 2.2 本地运行前端（可选）

需要 Node.js 20+（推荐 22 LTS）。命令与 [`SourceCode/frontend/README.md`](../../SourceCode/frontend/README.md) 一致：

```bash
cd SourceCode/frontend
npm install
npm run dev      # 启动本地开发服务器，按终端提示访问（Vite base 为 /studywell/）
npm run build    # 类型检查 + 生产构建，输出到 dist/
npm run preview  # 本地预览生产构建（访问 /studywell/）
```

数据边界与在线版相同：仅浏览器本地存储，无后端接口、无登录与多用户隔离；测试或演示结束后可在浏览器中清理对应 `localStorage` 前缀。

---

## 三、全栈版启动与运行

> 说明：以下启动方式、依赖、临时数据库与接口约定已与全栈实现对齐，并已按应用提交 `feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15` 在仓库外临时组合环境完成真实启动与接口实跑（52 passed / 0 failed / 0 skipped，详见 [`docs/v2/test-report.md`](test-report.md)）。当前 `feat/v2-tests` 分支本身不含实现代码；需体验完整服务时按上述提交组合运行。

### 3.1 入口、启动与端口

- 工作目录：`SourceCode/backend`；ASGI 入口：`app.main:app`；工厂函数：`app.main:create_app(db_path: str | None = None, frontend_dist: str | None = None)`。
- 启动方式（任选其一）：

  ```bash
  cd SourceCode/backend
  uvicorn app.main:app --host 127.0.0.1 --port 8000
  ```

  或：

  ```bash
  cd SourceCode/backend
  python run.py
  ```

- 环境变量 `STUDYWELL_PORT` 可覆盖端口；仓库根目录提供 `SourceCode/start_local.ps1`（Windows）与 `SourceCode/start_local.sh`（macOS / Linux）辅助启动脚本。
- 同源前端入口：`http://127.0.0.1:8000/studywell/`（访问 `/` 会跳转到 `/studywell/`）；API 前缀 `/api/v1/...`；健康检查 `GET /api/v1/health`。

### 3.2 依赖与 Python 版本

- Python 3.10+。
- 后端依赖位于 `SourceCode/backend/requirements.txt`，包含 `fastapi`、`uvicorn[standard]`、`PyJWT`、`bcrypt`、`httpx`、`pytest`；测试额外依赖位于 `SourceCode/backend/tests/requirements-test.txt`（`pytest>=8.0`、`httpx>=0.27`）。建议在仓库外临时虚拟环境安装，不修改实现依赖。

### 3.3 临时 SQLite 与初始化

- 指定临时数据库：环境变量 `STUDYWELL_DB_PATH` 指向临时目录中的 SQLite 文件（默认值为 `SourceCode/backend/data/studywell.db`，已加入 `.gitignore`）；也可在代码测试中通过 `create_app(db_path=str(tmp_path / "test.db"))` 指定。
- 可选环境变量 `STUDYWELL_FRONTEND_DIST` 指定前端构建产物目录。
- `init_db(db_path)` 幂等执行 `SourceCode/db/schema.sql` 与 v2 迁移（`user` 表增加 `username`、`password_hash`、`role`、`is_active` 字段）；每条 SQLite 连接都会设置 `PRAGMA foreign_keys = ON`。
- 验收测试必须使用临时 SQLite 文件，不得把数据库文件生成或提交到仓库；测试结束后删除临时目录。

### 3.4 认证、角色与管理端

- 认证实现：bcrypt + PyJWT HS256；签名密钥由 `STUDYWELL_JWT_SECRET` 指定（重启验证时两次启动传入**同一密钥**；未设置时自动随机生成）。支持 `Authorization: Bearer <token>` 与 HttpOnly Cookie `studywell_token`。
- 认证接口：
  - `POST /api/v1/auth/register`：请求 `{"username", "password", "displayName"?}`；密码长度 >= 6；重名返回 `409`；创建 `role=student`、`isActive=true` 的用户，返回 `201 {"user": {...}, "token": "..."}` 并写入 Cookie。
  - `POST /api/v1/auth/login`：请求 `{"username", "password"}`；密码错误返回 `401`，禁用账号返回 `403`；成功返回 `200 {"user": {...}, "token": "..."}` 并写入 Cookie。
  - `POST /api/v1/auth/logout`：返回 `200 {"ok": true}` 并清除 Cookie。
  - `GET /api/v1/auth/me`：已登录返回 `200 {"authenticated": true, "user": {...}}`；游客返回 `200 {"authenticated": false, "user": null}`；禁用账号返回 `403`。
- 身份与权限边界：
  - 游客免登录仅可访问游客 `userId`（`demo-user`、`normal-user` 或 `guest-*`），访问已注册用户数据返回 `401`。
  - 学生仅可访问自己的 `userId`，跨用户或越权操作返回 `403`；被禁用后旧 Token 立即返回 `403`。
  - 管理员由环境变量 `STUDYWELL_ADMIN_USERNAME` + `STUDYWELL_ADMIN_PASSWORD` 在启动时自动幂等创建，也可通过 `python -m app.cli init-admin` 或 `app.db.ensure_admin_user(db_path, username, password)` 初始化。**禁止使用任何硬编码真实凭据**；测试使用临时随机用户名与密码。
- 管理接口：
  - `GET /api/v1/admin/users`（不返回 `password_hash`）
  - `PATCH /api/v1/admin/users/{userId}/status`（请求 `{"isActive": true|false}`；管理员不能禁用自己，返回 `400`）
  - `POST /api/v1/admin/exercises`、`PATCH /api/v1/admin/exercises/{id}`、`DELETE /api/v1/admin/exercises/{id}`（被历史活动引用时删除返回 `409`）
  - `GET /api/v1/admin/feedbacks`、`DELETE /api/v1/admin/feedbacks/{id}`
  - 未认证或无效 Token 调用管理接口返回 `401`；已登录学生或已禁用账号调用管理接口返回 `403`。

### 3.5 核心业务接口

沿用 [`docs/spec/data-and-api.md`](../spec/data-and-api.md)：设置、动作库、专注会话、提醒日志、活动记录、每日统计、反馈与数据重置接口路径与语义不变（含幂等、非法状态流转 `409`、删除级联与 `SET NULL`、UTC+8 连续自然日统计、`demo` / `normal` 隔离与清空后重启不回填等）。

### 3.6 已实跑验收记录

| 项目 | 内容 |
| :--- | :--- |
| 应用里程碑提交 | `feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15` |
| 测试分支提交 | `feat/v2-tests` @ `051e92572ac85bacef5d104528639f7def920fe3`（已合入集成提交的版本） |
| 真实 HTTP 用例提交 | `feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` |
| 集成提交（最终复跑对象） | `feat/v2-fullstack` @ `23557467de65ad6f29cba9fcfa0b38d275774452` |
| 集成提交干净检出复跑 | `52 passed, 0 failed, 0 skipped`（37 项 SQLite + 15 项真实 HTTP），`52 passed in 36.93s`；不叠加外部测试文件，直接使用提交内 tests 与 docs/v2 |
| 里程碑组合环境复跑（历史证据） | `52 passed, 0 failed, 0 skipped`（37 项 SQLite + 15 项真实 HTTP），`52 passed in 37.18s` |
| 完整证据 | [`docs/v2/test-report.md`](test-report.md) 与 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md) |
| 后续 | 若后续应用或集成提交再有代码变更，需按第 5 节命令在变更后的提交上重新复跑全套并更新报告与验收矩阵 |

---

## 四、第一阶段独立 SQLite 测试（现在可运行）

### 4.1 测试范围

位于 `SourceCode/backend/tests/`，仅依赖 `pytest` 与 Python 标准库 `sqlite3`，不修改实现依赖，不写仓库文件：

- 每个测试通过 `conftest.py` 从仓库根定位 `SourceCode/db/schema.sql`，完整加载到 pytest `tmp_path` 下的临时 SQLite 数据库，并显式执行 `PRAGMA foreign_keys = ON`；
- 校验 7 张表表名清单、索引、可空列、外键 `ON DELETE` 动作与唯一约束声明；
- 校验 `source`、`study_session.status`、`reminder_log.action`、`exercise_item.category` 等 CHECK/枚举约束，以及设置范围、评分、时长、轮次等数值约束；
- 校验重复 `(session_id, round_no, attempt_no)` 与重复 `activity_record.reminder_id` 被拒；
- 校验删除 `study_session` 的级联删除与 `SET NULL` 语义、删除单条提醒的置空语义、多条 `NULL reminder_id` 不冲突、`PRAGMA foreign_key_check` 为空；
- 按契约校验统计口径 SQL：保留的完成记录在关联置空后仍计入完成次数，`skip` / `snooze` 随提醒删除，分母为 0 时达标率为 `null`，并按用户与 `source` 隔离。

### 4.2 安装测试依赖（推荐使用仓库外的临时虚拟环境）

测试依赖声明在 [`SourceCode/backend/tests/requirements-test.txt`](../../SourceCode/backend/tests/requirements-test.txt)（`pytest>=8.0` 与 `httpx>=0.27`；第一阶段 SQLite 测试仅需 pytest 与标准库 `sqlite3`，第二阶段真实 HTTP 用例使用 httpx）。请使用系统 Python 创建临时虚拟环境，不要把虚拟环境或缓存目录提交到仓库。

Windows PowerShell：

```powershell
python -m venv "$env:TEMP\studywell-test-venv"
& "$env:TEMP\studywell-test-venv\Scripts\python.exe" -m pip install -r SourceCode/backend/tests/requirements-test.txt
```

macOS / Linux：

```bash
python3 -m venv "${TMPDIR:-/tmp}/studywell-test-venv"
"${TMPDIR:-/tmp}/studywell-test-venv/bin/python" -m pip install -r SourceCode/backend/tests/requirements-test.txt
```

### 4.3 运行测试

在仓库根目录执行。Windows PowerShell：

```powershell
& "$env:TEMP\studywell-test-venv\Scripts\python.exe" -m pytest SourceCode/backend/tests -q
```

macOS / Linux：

```bash
"${TMPDIR:-/tmp}/studywell-test-venv/bin/python" -m pytest SourceCode/backend/tests -q
```

若已激活虚拟环境，也可直接执行：

```bash
python -m pytest SourceCode/backend/tests -q
```

**实测记录（2026-12-19）**：

```text
仅在 feat/v2-tests 检出运行（缺少全栈 app/main.py）：
python -m pytest SourceCode/backend/tests -q
...........................sssssssssssssss..........                     [100%]
37 passed, 15 skipped in 5.96s
（37 项第一阶段通过；15 项第二阶段因缺少 app/main.py 显式跳过，不计为通过）

临时组合环境实跑（应用 ba5e1941531999099251abea70227626c629fa15 + 本分支测试）：
python -m pytest SourceCode/backend/tests -q
....................................................                     [100%]
52 passed in 37.18s
（37 项第一阶段 + 15 项第二阶段全部实际执行通过，0 失败 0 跳过）

集成提交干净检出复跑（23557467de65ad6f29cba9fcfa0b38d275774452，不叠加任何外部测试文件）：
python -m pytest SourceCode/backend/tests -q
....................................................                     [100%]
52 passed in 36.93s
（37 项第一阶段 + 15 项第二阶段全部实际执行通过，0 失败 0 跳过）
```

运行环境为 Windows / Python 3.14.2 / pytest 9.2.0 / httpx 0.29.0 / FastAPI 0.168.3 / uvicorn 0.58.0 / PyJWT 2.15.1 / bcrypt 5.1.0。若希望连 `.pytest_cache` 也不在仓库目录生成，可追加 `-p no:cacheprovider`（或运行后删除 `.pytest_cache`）。测试数据库全部位于 pytest 的 `tmp_path` 或仓库外临时目录，运行后 `git status` 不应出现数据库文件。

---

## 五、第二阶段独立测试指南（真实 HTTP 接口 + 真实 SQLite 临时库）

> 第二阶段用例位于 `SourceCode/backend/tests/test_phase2_*.py`（共享支撑 `phase2_support.py`），覆盖验收矩阵 M-01 ~ M-12。已在里程碑应用提交 `ba5e1941531999099251abea70227626c629fa15`（组合环境）与集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452`（干净检出，不叠加外部测试文件）真实实跑并通过（15 项真实 HTTP + 37 项 SQLite = 52 passed, 0 failed, 0 skipped）；完整报告见 [`docs/v2/test-report.md`](test-report.md)。

### 5.1 基本原则

1. **真实服务与真实数据库**：测试启动真实 `uvicorn app.main:app` 子进程，连接真实 SQLite 临时数据库文件，通过 `httpx` 发送真实 HTTP 请求验证；禁止 mock 接口、禁止绕过鉴权、禁止用内存假数据伪装通过。
2. **不修改实现代码**：最终复跑在临时目录干净检出集成提交 `23557467de65ad6f29cba9fcfa0b38d275774452`，**不叠加任何外部测试文件**，直接使用提交内 `SourceCode/backend/tests/` 运行；里程碑组合验证方式仅用于历史证据复核。发现实现缺陷时保留失败用例与完整输出，原样记录，不弱化断言、不跳过失败用例。
3. **不污染仓库**：临时数据库、虚拟环境、日志与测试输出全部放在操作系统临时目录（如 `$env:TEMP` 或 `mktemp -d` 创建的目录），不写入仓库；测试结束后停止服务并删除临时目录。
4. **不使用真实个人资料或密钥**：测试账号与反馈内容使用虚构数据。

### 5.2 准备临时环境与临时数据库

以下为最终集成复跑实际执行的完整可复跑流程（Windows PowerShell；macOS / Linux 可按同样步骤替换临时目录、`python3` 与路径分隔符）；**不叠加任何外部测试文件，直接从集成提交检出**：

```powershell
# 1. 在仓库外临时目录干净检出集成提交（不修改现有仓库）
$runDir = Join-Path $env:TEMP ("studywell-v2-integrated-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runDir | Out-Null
git init $runDir
git -C $runDir remote add origin https://github.com/AdAstra888/studywell.git
git -C $runDir -c http.sslBackend=openssl fetch origin feat/v2-fullstack
git -C $runDir checkout 23557467de65ad6f29cba9fcfa0b38d275774452
if ((git -C $runDir rev-parse HEAD).Trim() -ne "23557467de65ad6f29cba9fcfa0b38d275774452") { throw "集成提交不一致" }

# 2. 不叠加、不复制任何外部测试文件，直接使用提交内 SourceCode/backend/tests 与 docs/v2

# 3. 在仓库外临时虚拟环境安装提交内应用依赖与测试依赖
$venv = "$runDir-venv"
python -m venv $venv
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install -r "$runDir\SourceCode\backend\requirements.txt" -r "$runDir\SourceCode\backend\tests\requirements-test.txt"

# 4. 进入干净检出目录运行全套测试
Set-Location $runDir
$env:PYTHONDONTWRITEBYTECODE = "1"
& $py -m pytest SourceCode/backend/tests -q
```

说明：

- 干净检出目录包含 `<临时检出根>/SourceCode/backend/app/main.py`、`<临时检出根>/SourceCode/backend/tests/` 与 `docs/v2/`；如需自定义路径，可设置 `STUDYWELL_BACKEND_DIR` 或 `STUDYWELL_REPO_ROOT`。
- 历史里程碑组合验证方式（仅用于复核首轮证据）：检出 `ba5e1941531999099251abea70227626c629fa15` 后叠加 `feat/v2-tests` @ `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` 的 `SourceCode/backend/tests/`，输出同为 `52 passed in 37.18s`；最终验收以集成提交干净检出结果为准。
- 无需手动启动服务：第二阶段 pytest 夹具会为每个用例启动独立 `uvicorn app.main:app` 子进程（工作目录 `SourceCode/backend`，仅监听 `127.0.0.1` 随机空闲端口），并通过环境变量传入：临时 SQLite 文件路径 `STUDYWELL_DB_PATH`（位于 pytest `tmp_path`）、随机 `STUDYWELL_JWT_SECRET`、`STUDYWELL_PORT`、随机管理员 `STUDYWELL_ADMIN_USERNAME` / `STUDYWELL_ADMIN_PASSWORD`、临时前端 dist 目录 `STUDYWELL_FRONTEND_DIST`；启动后轮询 `GET /api/v1/health` 至就绪，服务日志写入临时目录，失败时随断言信息输出脱敏摘要。

### 5.3 运行真实接口测试

1. 在干净的集成提交检出根目录，使用临时虚拟环境执行：

   ```powershell
   Set-Location $runDir
   $env:PYTHONDONTWRITEBYTECODE = "1"
   & $py -m pytest SourceCode/backend/tests -q
   ```

   只跑第二阶段用例可追加 `-k phase2`；若希望不生成 `.pytest_cache` 可追加 `-p no:cacheprovider`。
2. 本次集成提交干净检出实跑完整输出（`23557467de65ad6f29cba9fcfa0b38d275774452`，不叠加外部测试文件）：

   ```text
   ....................................................                     [100%]
   52 passed in 36.93s
   ```

   即 37 项第一阶段 SQLite 用例 + 15 项第二阶段真实 HTTP 用例全部实际执行并通过，0 failed、0 skipped；里程碑组合环境输出为 `52 passed in 37.18s`，结果一致。
3. 用例清单与验收矩阵对应关系：认证/游客/权限（`test_phase2_auth_and_guest.py`）、管理员动作库与反馈（`test_phase2_admin_and_feedback.py`）、设置/专注流程/统计/幂等（`test_phase2_business_flows.py`）、纠错与统计重算（`test_phase2_corrections_stats.py`）、重置隔离与重启持久化（`test_phase2_reset_persistence.py`）。在集成提交或叠加了全栈实现的检出中，所有第二阶段用例都应实际执行（输出中不应出现这些用例的 `skipped`）；若当前检出缺少 `SourceCode/backend/app/main.py`，夹具会显式跳过并给出原因，跳过不计为通过。
4. 保存完整命令与原始输出（含通过/失败数量与失败堆栈）；若存在失败，保留失败用例并在验收矩阵中如实标记「未通过」，记录缺陷现象与原始（脱敏）输出，不调整断言掩盖问题。完整结果与证据见 [`docs/v2/test-report.md`](test-report.md)。

### 5.4 重启持久化测试方法

1. 用例 `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state` 已实现并实跑通过：首次启动后写入设置、会话、提醒、活动记录与反馈，并执行 `demo+clear` 制造空态；停止 `uvicorn` 子进程后重新启动**新的** `uvicorn app.main:app` 进程，使用**同一临时 SQLite 文件路径**、**同一 `STUDYWELL_JWT_SECRET`**、同一随机管理员凭据。
2. 重启后断言：旧 Token（同一密钥）仍可访问 `/api/v1/auth/me`；原账号重新登录成功；管理员仍可登录并查看用户列表；设置、会话、提醒、活动记录（含 `sessionId` / `reminderId` 关联）与反馈全部保留；每日统计结果与重启前一致；已清空的 `demo` 数据仍为空、不会自动回填示例数据；第二个学生的旧 Token 与重新登录 Token 读写第一个学生数据均返回 `403`，独立游客会话（无 Token/Cookie）访问已注册学生数据与写入均返回 `401`，且第一个学生的数据保持完整。
3. 手动验证真实服务启动/重启时，可参考以下流程（所有凭据运行时随机生成，不写入仓库）：

   ```powershell
   $env:STUDYWELL_DB_PATH = "$runDir\studywell.sqlite3"
   $env:STUDYWELL_JWT_SECRET = [Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))
   $env:STUDYWELL_ADMIN_USERNAME = "admin_" + [guid]::NewGuid().ToString("N").Substring(0, 8)
   $env:STUDYWELL_ADMIN_PASSWORD = "AdminPass_" + [guid]::NewGuid().ToString("N").Substring(0, 12)
   $env:STUDYWELL_PORT = "8000"
   Set-Location "$runDir\SourceCode\backend"
   & $py -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   # 另一终端：Invoke-RestMethod http://127.0.0.1:8000/api/v1/health 确认 200
   # 停止进程后保留 STUDYWELL_DB_PATH 文件与同一 STUDYWELL_JWT_SECRET，再次执行同一 uvicorn 启动命令
   ```

   重启前后保持 `STUDYWELL_DB_PATH` 指向同一个临时 SQLite 文件（不要删除或替换文件）与同一 `STUDYWELL_JWT_SECRET`，即可验证旧 Token 继续有效与数据持久化。
4. 测试结束后停止服务、删除临时运行目录与虚拟环境，并确认仓库 `git status` 中没有 SQLite 文件、日志、缓存或凭据等未跟踪产物。

### 5.5 第二阶段测试依赖说明

- `SourceCode/backend/tests/requirements-test.txt` 已更新为 `pytest>=8.0` 与 `httpx>=0.27`：第一阶段只依赖 pytest 与标准库 `sqlite3`，第二阶段真实 HTTP 用例通过 `httpx` 访问真实服务；后端实现依赖（`SourceCode/backend/requirements.txt`）包含 `fastapi`、`uvicorn[standard]`、`PyJWT`、`bcrypt`、`httpx`、`pytest`，Python 3.10+。
- 安装时使用仓库外临时虚拟环境，不修改前端或后端实现依赖文件；测试账号、管理员凭据与 JWT 密钥均由测试临时随机生成，不使用固定或真实凭据；失败信息与服务日志经脱敏处理（去除 Authorization、Cookie、Token、密码、密钥等）。

---

## 六、常见问题与数据边界提醒

1. **GitHub Pages 刷新 404**：静态原型使用 Hash 路由并配置 `base: '/studywell/'`，请通过 `https://adastra888.github.io/studywell/#/records` 这类完整地址访问，不要去掉 `#` 或 `/studywell/` 子路径。
2. **静态原型数据丢失**：数据保存在浏览器 `localStorage`；使用无痕窗口、更换浏览器/设备或清理站点数据后不会保留，这是静态原型的数据边界，不影响全栈版 SQLite 持久化验收。
3. **静态原型重置/清空是否影响正常记录**：不会。演示与正常数据分属 `studywell_demo_v1_*` 与 `studywell_user_v1_*` 前缀；清空后空数组持久化，刷新不会自动回填示例数据。
4. **pytest 缺失**：不要在仓库实现依赖中直接安装测试库；按第 4.2 节在仓库外创建临时虚拟环境安装 `requirements-test.txt` 后运行。
5. **测试产物污染仓库**：第一阶段测试数据库只写入 pytest `tmp_path`；若生成了 `.pytest_cache`，可加 `-p no:cacheprovider` 或运行后清理。第二阶段务必使用临时目录中的 SQLite 文件，结束后删除临时目录并检查 `git status`。
6. **第二阶段用例显示 skipped**：说明当前检出缺少 `SourceCode/backend/app/main.py`（尚未叠加 `feat/v2-fullstack` 实现），不是通过；请在明确的全栈提交上叠加测试后重新运行，确认这些用例实际执行并通过/失败。
