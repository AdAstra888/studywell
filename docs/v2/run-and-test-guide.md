# StudyWell（学憩）第二阶段运行与测试指南

> 文档状态：第二阶段第一次返工验证完成（基于最新集成提交 `9a0e2dc5a434688f6fe7ba111cbf5105a597320c` 干净检出实跑通过；本次收尾文档提交待合入锁定最终集成 SHA 后做最后只读复跑留档）。
>
> 当前集成验证提交：`feat/v2-fullstack` @ `9a0e2dc5a434688f6fe7ba111cbf5105a597320c`；测试分支提交（已合入）：`feat/v2-tests` @ `fe9556b1d4270486e7fd7e23cff5353f941621d0`；真实 HTTP 用例提交：`6d5ffea6732378911ecfe18b9d788d16fd6f17d0`；应用里程碑：`ba5e1941531999099251abea70227626c629fa15`；旧基线 `9ba75686bf3b857d9dbdabafc517cf3271ad26ca`（缺陷④失败历史保留在报告中）。
>
> 当前验证结果（集成 `9a0e2dc5` 干净检出，不叠加外部测试文件）：实跑 A 仅装 `tests/requirements-test.txt` 运行 SQLite 子集 **37 passed in 5.17s**（exit 0，0 skipped，未安装 fastapi/uvicorn）；实跑 B 同时安装两套依赖执行全套 **54 passed in 47.95s**（exit 0，54 passed / 0 failed / 0 skipped：37 SQLite + 17 HTTP）。详见 [`docs/v2/test-report.md`](test-report.md) 与 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)。
>
> 适用对象：需要运行 StudyWell（学憩）原型或全栈版、执行独立验收测试的开发与测试人员
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/v2/test-report.md`](test-report.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)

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
| 版本标识 | 可复测标签 `v1.0-proto-r2`（保留首版标签 `v1.0-proto-r1`） | 全栈实现分支 `feat/v2-fullstack`（验收时记录最新集成 commit SHA） |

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

> 说明：以下启动方式、依赖、临时数据库与接口约定已与全栈实现对齐，并已按集成提交 `9a0e2dc5a434688f6fe7ba111cbf5105a597320c` 完成干净检出实跑（54 passed / 0 failed / 0 skipped）。体验完整服务请使用最新集成提交，按第 5 节干净检出流程运行；当前 `feat/v2-tests` 分支本身不含实现代码。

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
- 注意：启动脚本 `SourceCode/start_local.ps1` 在无 dist/node_modules/.venv 的全新 Windows PowerShell 5.1 环境自动安装依赖与失败明确报错属脚本路径，需独立验收（见验收矩阵 3.3）；不能以 pytest 通过替代。

### 3.2 依赖与 Python 版本

- Python 3.10+。
- 后端运行时依赖位于 `SourceCode/backend/requirements.txt`，包含 `fastapi`、`uvicorn[standard]`、`PyJWT`、`bcrypt`、`httpx`、`pytest`；测试依赖位于 `SourceCode/backend/tests/requirements-test.txt`（`pytest>=8.0`、`httpx>=0.27`）。
- **只运行第一阶段 SQLite 子集**：只需安装 `SourceCode/backend/tests/requirements-test.txt`，不需要 `fastapi` / `uvicorn`；
- **运行完整测试套件（含真实 HTTP 用例）**：必须同时安装 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`。建议都在仓库外临时虚拟环境安装，不修改实现依赖。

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

### 3.6 当前验收记录与提交 SHA

| 项目 | 内容 |
| :--- | :--- |
| 应用里程碑提交 | `feat/v2-fullstack` @ `ba5e1941531999099251abea70227626c629fa15`（历史里程碑） |
| 测试分支提交（已合入本次集成） | `feat/v2-tests` @ `fe9556b1d4270486e7fd7e23cff5353f941621d0` |
| 真实 HTTP 用例提交 | `6d5ffea6732378911ecfe18b9d788d16fd6f17d0` |
| 当前集成验证提交 | `feat/v2-fullstack` @ `9a0e2dc5a434688f6fe7ba111cbf5105a597320c` |
| 旧基线提交（缺陷④失败历史） | `feat/v2-fullstack` @ `9ba75686bf3b857d9dbdabafc517cf3271ad26ca` |
| 干净集成复跑 A（仅测试依赖 SQLite 子集） | `37 passed in 5.17s`（exit 0，0 skipped，见 4.2） |
| 干净集成复跑 B（两套依赖完整套件） | `54 passed in 47.95s`（exit 0，54 passed / 0 failed / 0 skipped：37 SQLite + 17 HTTP，见 4.3） |
| 历史失败证据（保留不覆盖） | 首轮 51 passed/1 failed → 52 passed；旧基线 9ba75686 临时组合更新后测试 `2 failed, 52 passed in 43.11s`（缺陷④） |
| 完整证据 | [`docs/v2/test-report.md`](test-report.md) 与 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md) |

---

## 四、测试运行命令（两种场景分开）

> 两种场景必须区分依赖：仅装测试依赖只能跑 SQLite 子集；要跑 `SourceCode/backend/tests/` 全目录（含真实 HTTP 用例）必须同时安装应用依赖，否则在包含 `app/main.py` 的集成检出上会因缺少 `fastapi`/`uvicorn` 启动服务失败。

### 4.1 测试范围

- **第一阶段 SQLite 子集（37 项）**：`test_schema_sqlite.py`、`test_constraints.py`、`test_delete_semantics.py`、`test_stats_contract.py`，仅依赖 pytest 与标准库 `sqlite3`，每个测试从仓库根定位 `SourceCode/db/schema.sql` 并加载到 `tmp_path` 临时 SQLite，显式 `PRAGMA foreign_keys = ON`，不写仓库文件。
- **第二阶段真实 HTTP 用例（返工后 17 项）**：`test_phase2_*.py`，共享支撑 `phase2_support.py`；启动真实 `uvicorn app.main:app`（`127.0.0.1` 随机空闲端口）、临时 SQLite 文件、随机管理员凭据与随机 JWT 密钥，通过 `httpx` 发真实 HTTP 请求。返工新增/修正：
  - 修正 `test_reset_demo_and_normal_isolation_and_validation`：普通学生 `demo+reseed` 保留 normal 与共用偏好 false；保留 `demo-user` 恢复全部默认（45/5/10/5/true/true）；
  - 新增 `test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences`：非默认关闭状态（normal 25/3、demo 15/3、reminderEnabled=false、soundEnabled=false）下验证 `demo+clear`/`demo+reseed` 与重启后设置持久化；
  - 新增 `test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed`：清空演示→同库重启→全新客户端登录空态不复活、从未初始化对比、显式 `demo+reseed` 恢复 10/11/6 与 66.7%。
  - 完整测试套件返工后共 54 项（37 SQLite + 17 真实 HTTP）。

### 4.2 场景 A：仅运行第一阶段 SQLite 子集（只安装测试依赖）

新环境只安装 `SourceCode/backend/tests/requirements-test.txt`（本场景不安装 `SourceCode/backend/requirements.txt`，`fastapi` / `uvicorn` 不需要存在）：

Windows PowerShell（在仓库根目录或干净检出根目录执行）：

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

macOS / Linux（同等步骤替换虚拟环境路径与 `python3`；命令中的测试文件列表相同）。

**实测输出（2026-12-19，集成提交 `9a0e2dc5` 干净检出；新临时 venv 仅装 `pytest>=8.0`/`httpx>=0.27`，确认未安装 `fastapi`/`uvicorn`）：**

```text
.....................................                                    [100%]
37 passed in 5.17s
```

退出码 0，37 passed / 0 failed / 0 skipped。

### 4.3 场景 B：运行完整测试套件（需同时安装应用依赖）

完整套件包含真实 HTTP 用例，必须同时安装 `SourceCode/backend/requirements.txt` 与 `SourceCode/backend/tests/requirements-test.txt`。推荐按第 5 节在仓库外临时目录干净检出最新集成提交（不叠加外部测试文件）后执行：

```powershell
$runDir = Join-Path $env:TEMP ("studywell-v2-integrated-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $runDir | Out-Null
git init $runDir
git -C $runDir remote add origin https://github.com/AdAstra888/studywell.git
git -C $runDir -c http.sslBackend=openssl fetch origin feat/v2-fullstack
$integrationSha = "9a0e2dc5a434688f6fe7ba111cbf5105a597320c"   # 最终锁定集成 SHA 提供后替换
git -C $runDir checkout $integrationSha
if ((git -C $runDir rev-parse HEAD).Trim() -ne $integrationSha) { throw "集成提交不一致" }
$venv = "$runDir-venv"
python -m venv $venv
$py = Join-Path $venv "Scripts\python.exe"
& $py -m pip install -r "$runDir\SourceCode\backend\requirements.txt" -r "$runDir\SourceCode\backend\tests\requirements-test.txt"
Set-Location $runDir
$env:PYTHONDONTWRITEBYTECODE = "1"
& $py -m pytest SourceCode/backend/tests -q
```

**当前实际验证记录（2026-12-19）：**

```text
集成提交 9a0e2dc5a434688f6fe7ba111cbf5105a597320c 干净检出（不叠加外部测试文件）：
......................................................                   [100%]
54 passed in 47.95s
退出码 PYTEST_EXIT=0；54 passed / 0 failed / 0 skipped（37 项 SQLite + 17 项真实 HTTP）

历史证据（保留不覆盖；旧测试/旧基线仅用于对比）：
- 首轮旧测试：51 passed, 1 failed in 37.57s → 修正测试假设 → 52 passed
- 旧基线 9ba75686 临时组合（更新后 54 项测试）：2 failed, 52 passed in 43.11s
  失败用例：
- test_phase2_reset_persistence.py::test_reset_demo_and_normal_isolation_and_validation
- test_phase2_reset_persistence.py::test_normal_student_demo_clear_and_reseed_preserve_normal_and_shared_preferences
  失败断言：普通学生 demo+reseed 后 reminderEnabled 应为 False、实际为 True（缺陷④，新集成已修复）。
```

> 本次收尾文档提交待合入锁定最终集成 SHA 后，按上述命令在最终 SHA 上做最后只读复跑并留档。

运行环境为 Windows / Python 3.14.2 / pytest 9.2.0 / httpx 0.29.0 / FastAPI 0.168.3 / uvicorn 0.58.0 / PyJWT 2.15.1 / bcrypt 5.1.0。若希望连 `.pytest_cache` 也不在仓库目录生成，可追加 `-p no:cacheprovider`（或运行后删除 `.pytest_cache`）。测试数据库全部位于 pytest 的 `tmp_path` 或仓库外临时目录，运行后 `git status` 不应出现数据库文件。

---

## 五、第二阶段独立测试指南（真实 HTTP 接口 + 真实 SQLite 临时库）

> 第二阶段用例位于 `SourceCode/backend/tests/test_phase2_*.py`（共享支撑 `phase2_support.py`），覆盖验收矩阵 M-01 ~ M-12。返工后真实 HTTP 用例共 17 项（原 15 项 + 新增 2 项回归）。已在集成提交 `9a0e2dc5a434688f6fe7ba111cbf5105a597320c` 干净检出（不叠加外部测试文件）实跑全套 **54 passed / 0 failed / 0 skipped**（47.95s）。浏览器/脚本路径边界见验收矩阵 3.3，不因 pytest 通过而写成通过。

### 5.1 基本原则

1. **真实服务与真实数据库**：测试启动真实 `uvicorn app.main:app` 子进程，连接真实 SQLite 临时数据库文件，通过 `httpx` 发送真实 HTTP 请求验证；禁止 mock 接口、禁止绕过鉴权、禁止用内存假数据伪装通过。
2. **不修改实现代码**：最终复跑在仓库外临时目录干净检出**最新集成提交**，**不叠加任何外部测试文件**，直接使用提交内 `SourceCode/backend/tests/` 运行；临时组合叠加测试仅用于修复前基线差异定位，不得作为最终验收结果。发现实现缺陷时保留失败用例与完整输出，原样记录，不弱化断言、不跳过失败用例。
3. **不污染仓库**：临时数据库、虚拟环境、日志与测试输出全部放在操作系统临时目录（如 `$env:TEMP` 或 `mktemp -d` 创建的目录），不写入仓库；测试结束后停止服务并删除临时目录。
4. **不使用真实个人资料或密钥**：测试账号与反馈内容使用虚构数据；所有凭据运行时随机生成。
5. **浏览器/脚本路径边界**：返工问题 ① PowerShell 启动脚本自动安装、② 禁用学生旧页循环请求与提示、③ 新浏览器自动 POST reset、④ 前端实际弹提醒、⑤ 静态/后端入口区分与失败重试属浏览器/脚本独立验收，不得用 API pytest 通过替代（详见验收矩阵 3.3）。

### 5.2 准备临时环境与干净检出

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

# 2. 不复制任何外部测试文件：直接使用提交内 SourceCode/backend/tests 与 docs/v2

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
- 仅运行第一阶段 SQLite 子集时不需要 `app/main.py` 与后端运行时依赖，按第 4.2 节仅安装 `tests/requirements-test.txt` 并指定 4 个 SQLite 测试文件。
- 无需手动启动服务：第二阶段 pytest 夹具会为每个用例启动独立 `uvicorn app.main:app` 子进程（工作目录 `SourceCode/backend`，仅监听 `127.0.0.1` 随机空闲端口），并通过环境变量传入：临时 SQLite 文件路径 `STUDYWELL_DB_PATH`（位于 pytest `tmp_path`）、随机 `STUDYWELL_JWT_SECRET`、`STUDYWELL_PORT`、随机管理员 `STUDYWELL_ADMIN_USERNAME` / `STUDYWELL_ADMIN_PASSWORD`、临时前端 dist 目录 `STUDYWELL_FRONTEND_DIST`；启动后轮询 `GET /api/v1/health` 至就绪，服务日志写入临时目录，失败时随断言信息输出脱敏摘要。

### 5.3 运行真实接口测试

1. 在干净的集成提交检出根目录，使用临时虚拟环境执行：

   ```powershell
   Set-Location $runDir
   $env:PYTHONDONTWRITEBYTECODE = "1"
   & $py -m pytest SourceCode/backend/tests -q
   ```

   只跑第二阶段用例可追加 `-k phase2`；只跑第一阶段 SQLite 子集见第 4.2 节；若希望不生成 `.pytest_cache` 可追加 `-p no:cacheprovider`。
2. 集成提交 `9a0e2dc5` 干净检出实跑完整输出为 `54 passed in 47.95s`（exit 0，54 passed / 0 failed / 0 skipped）；SQLite 子集实跑为 `37 passed in 5.17s`（exit 0，0 skipped）。历史旧基线 `9ba75686` 临时组合的 `2 failed, 52 passed in 43.11s`（缺陷④）作为修复前失败证据保留在 test-report §1.3。
3. 用例清单与验收矩阵对应关系：认证/游客/权限（`test_phase2_auth_and_guest.py`）、管理员动作库与反馈（`test_phase2_admin_and_feedback.py`）、设置/专注流程/统计/幂等（`test_phase2_business_flows.py`）、纠错与统计重算（`test_phase2_corrections_stats.py`）、重置隔离/设置语义回归/跨会话空态与重启持久化（`test_phase2_reset_persistence.py`）。在集成提交或叠加了全栈实现的检出中，所有第二阶段用例都应实际执行（输出中不应出现这些用例的 `skipped`）；若当前检出缺少 `SourceCode/backend/app/main.py`，夹具会显式跳过并给出原因，跳过不计为通过。
4. 保存完整命令与原始输出（含通过/失败数量与失败堆栈）；若存在失败，保留失败用例并在验收矩阵中如实标记「未通过」，记录缺陷现象与原始（脱敏）输出，不调整断言掩盖问题。完整结果与证据见 [`docs/v2/test-report.md`](test-report.md)。

### 5.4 重启持久化与跨会话空态测试方法

1. 用例 `test_phase2_reset_persistence.py::test_restart_persists_sqlite_data_and_cleared_state`：首次启动后写入设置、会话、提醒、活动记录与反馈并执行 `demo+clear`；停止 `uvicorn` 子进程后用**同一临时 SQLite 文件路径**、**同一 `STUDYWELL_JWT_SECRET`**、同一随机管理员凭据重启新进程，验证旧 Token、重新登录、管理员登录、数据与统计保持，清空后的 demo 仍为空；重启后第二个学生旧 Token/重新登录跨用户读写 403、独立游客会话访问学生数据 401。
2. 用例 `test_phase2_reset_persistence.py::test_cleared_demo_stays_empty_across_restart_and_fresh_login_until_explicit_reseed`：学生显式 `demo+clear` → 同一临时 SQLite 重启新进程 → 全新 HTTP 客户端（无旧 Cookie/Token）登录并跨会话重复登录，验证 sessions/reminders/activities 不复活、stats 为 0 与 `null` 空态、登录不自动触发 `data/reset` 或示例播种；同时验证从未初始化学生登录不自动播种；只有显式 `data/reset(demo+reseed)` 才恢复 10 会话/11 提醒/6 活动与整体达标率 66.7%。该用例仅覆盖 API 层，③ 前端新浏览器自动 POST reset 路径需浏览器独立验收。
   新契约同时新增 `GET /api/v1/users/{userId}/demo-state`（返回 `demoDataState=uninitialized|seeded|cleared`）与 `/studywell/` HTML 的 `studywell-runtime=backend` meta；本轮补充冒烟观察到对应取值，但未纳入 pytest 自动化，浏览器消费路径仍属独立验收。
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

- `SourceCode/backend/tests/requirements-test.txt` 为 `pytest>=8.0` 与 `httpx>=0.27`：第一阶段 SQLite 子集只需 pytest 与标准库 `sqlite3`（仅装该文件即可，见 4.2）；第二阶段真实 HTTP 用例通过 `httpx` 访问真实服务，且需要 `SourceCode/backend/requirements.txt` 中的 `fastapi`、`uvicorn[standard]` 等运行时依赖（见 4.3）。
- 安装时使用仓库外临时虚拟环境，不修改前端或后端实现依赖文件；测试账号、管理员凭据与 JWT 密钥均由测试临时随机生成，不使用固定或真实凭据；失败信息与服务日志经脱敏处理（去除 Authorization、Cookie、Token、密码、密钥等）。

---

## 六、常见问题与数据边界提醒

1. **GitHub Pages 刷新 404**：静态原型使用 Hash 路由并配置 `base: '/studywell/'`，请通过 `https://adastra888.github.io/studywell/#/records` 这类完整地址访问，不要去掉 `#` 或 `/studywell/` 子路径。
2. **静态原型数据丢失**：数据保存在浏览器 `localStorage`；使用无痕窗口、更换浏览器/设备或清理站点数据后不会保留，这是静态原型的数据边界，不影响全栈版 SQLite 持久化验收。
3. **静态原型重置/清空是否影响正常记录**：不会。演示与正常数据分属 `studywell_demo_v1_*` 与 `studywell_user_v1_*` 前缀；清空后空数组持久化，刷新不会自动回填示例数据。
4. **只装测试依赖却运行整个测试目录报缺 fastapi/uvicorn**：请按第 4 节区分两种场景——仅跑 SQLite 子集（4.2，只装 `tests/requirements-test.txt`）或完整套件（4.3，同时安装 `backend/requirements.txt` 与 `tests/requirements-test.txt`）。
5. **测试产物污染仓库**：第一阶段测试数据库只写入 pytest `tmp_path`；若生成了 `.pytest_cache`，可加 `-p no:cacheprovider` 或运行后清理。第二阶段务必使用临时目录中的 SQLite 文件，结束后删除临时目录并检查 `git status`。
6. **第二阶段用例显示 skipped**：说明当前检出缺少 `SourceCode/backend/app/main.py`（未在集成提交或未包含全栈实现），不是通过；请在最新集成提交干净检出后重新运行，确认这些用例实际执行并通过/失败。
7. **返工新增回归与修复验证**：更新后 54 项测试在旧集成 9ba75686 临时组合上为 2 failed / 52 passed（均为缺陷④：普通学生 demo 重置共用开关被置 true），作为修复前失败证据保留；在新集成 9a0e2dc5 干净检出上全套 54 passed / 0 failed / 0 skipped，修复已验证。浏览器/脚本路径 ①~⑤ 仍需独立验收，详见验收矩阵 3.3。
