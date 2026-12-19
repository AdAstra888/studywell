# StudyWell（学憩）第二阶段运行与测试指南（初版）

> 文档状态：初版（静态原型运行方式已按仓库现状整理；第一阶段独立 SQLite 测试已验证可运行；全栈版启动细节待全栈实现分支 `feat/v2-fullstack` 明确提交后对齐回填）
>
> 适用对象：需要运行 StudyWell（学憩）原型或全栈版、执行独立验收测试的开发与测试人员
>
> 相关文档：[`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md)、[`docs/spec/data-and-api.md`](../spec/data-and-api.md)

---

## 一、两种运行形态的区别

StudyWell（学憩）当前存在两种形态，二者的启动方式、适用场景与数据边界完全不同，请先确认需要运行哪一种：

| 对比项 | 静态原型（GitHub Pages 在线版） | 全栈版（FastAPI + SQLite 临时库 + 登录/角色/管理端） |
| :--- | :--- | :--- |
| 访问入口 | 在线：<https://adastra888.github.io/studywell/>（免登录直开）；或本地 Vite 开发/预览服务 | 本机启动 FastAPI 服务与前端后访问；具体地址、端口、启动命令待 `feat/v2-fullstack` 明确提交后回填 |
| 路由方式 | Hash 路由（`createWebHashHistory`）：`#/`、`#/exercises`、`#/records`、`#/settings`；GitHub Pages 子路径 `/studywell/` 下任意页面刷新不出现 404 | 待对齐（前端路由与后端基地址配置以全栈实现为准） |
| 数据存储 | 浏览器 `localStorage`，无后端数据库：演示示例数据使用 `studywell_demo_v1_*`，正常记录使用 `studywell_user_v1_*`，前缀隔离 | 服务端 SQLite 数据库 + 登录会话/角色；测试时必须指向**临时 SQLite 文件**，不得写入仓库或使用真实个人数据 |
| 登录与角色 | 无登录、无用户体系；通过「演示模式 / 正常模式」切换数据前缀 | 包含游客访问、学生登录与管理员角色（具体登录/注册接口、鉴权方式、管理员初始化方式待对齐） |
| 管理端 | 无管理端 | 管理用户、管理动作库、查看/管理反馈等管理接口与页面（具体路径与权限契约待对齐） |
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

## 三、全栈版启动与运行（待 `feat/v2-fullstack` 明确提交后回填）

当前 `main` 分支与仓库现有代码中**尚未包含** FastAPI 后端实现与登录/角色/管理端，因此本指南不编造尚未验证的启动命令、依赖清单、环境变量或接口路径。待全栈实现分支 `feat/v2-fullstack` 给出明确 commit SHA 后，按真实实现回填下表并同步更新验收矩阵：

| 待对齐项 | 需要回填的内容 | 当前状态 |
| :--- | :--- | :--- |
| 明确定位提交 | `feat/v2-fullstack` 的 commit SHA 与验收所用提交 | 待对齐 |
| Python 运行依赖 | 后端依赖文件路径与安装命令（不写入实现代码） | 待对齐 |
| 启动命令与端口 | FastAPI 启动入口、监听端口、健康检查端点 | 待对齐 |
| 临时 SQLite 配置 | 指定 SQLite 数据库文件路径的配置项/环境变量（指向临时目录） | 待对齐 |
| 初始化与种子数据 | 管理员账号初始化方式、内置动作库与演示示例数据初始化方式 | 待对齐 |
| 登录与角色契约 | 游客/学生/管理员登录接口、凭证传递方式、`401`/`403` 约定 | 待对齐 |
| 管理端接口 | 用户管理、动作库管理、反馈管理的路径与请求/响应格式 | 待对齐 |
| 前端联调 | 全栈版前端构建与后端基地址配置方式 | 待对齐 |

在回填完成前，请勿使用猜测的命令启动或测试全栈版。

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

测试依赖声明在 [`SourceCode/backend/tests/requirements-test.txt`](../../SourceCode/backend/tests/requirements-test.txt)（当前仅 `pytest>=8.0`）。请使用系统 Python 创建临时虚拟环境，不要把虚拟环境或缓存目录提交到仓库。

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

**实测记录（2026-12-19）**：Windows / Python 3.14.2 / pytest 9.2.0，执行 `python -m pytest SourceCode/backend/tests -q` 输出 `37 passed in 5.45s`。若希望连 `.pytest_cache` 也不在仓库目录生成，可追加 `-p no:cacheprovider`（或运行后删除 `.pytest_cache`）。测试数据库全部位于 pytest 的 `tmp_path`，运行后 `git status` 不应出现数据库文件。

---

## 五、第二阶段独立测试指南（真实 HTTP 接口 + 真实 SQLite 临时库）

> 本节方法为第二阶段通用流程；具体启动命令、配置项名称、登录/管理接口与测试客户端依赖，待 `feat/v2-fullstack` 明确提交对齐后补充到本文档与 `SourceCode/backend/tests/requirements-test.txt`。当前不得用模拟接口或直接改实现的方式替代真实服务测试。

### 5.1 基本原则

1. **真实服务与真实数据库**：测试必须启动真实 FastAPI 进程，连接真实 SQLite 临时数据库文件，通过真实 HTTP 请求验证；禁止 mock 接口、禁止绕过鉴权、禁止用内存假数据伪装通过。
2. **不修改实现代码**：在临时目录检出 `feat/v2-fullstack` 的明确提交，叠加或引用 `feat/v2-tests` 的测试文件运行；发现实现缺陷时保留失败用例与完整输出，原样记录，不弱化断言、不跳过失败用例。
3. **不污染仓库**：临时数据库、虚拟环境、日志与测试输出全部放在操作系统临时目录（如 `$env:TEMP` 或 `mktemp -d` 创建的目录），不写入仓库；测试结束后停止服务并删除临时目录。
4. **不使用真实个人资料或密钥**：测试账号与反馈内容使用虚构数据。

### 5.2 准备临时环境与临时数据库

1. 创建仓库外的临时运行目录与临时 SQLite 文件路径（以下仅为目录准备示例，具体服务配置项待对齐）：

   Windows PowerShell：

   ```powershell
   $runDir = Join-Path $env:TEMP ("studywell-v2-phase2-" + [guid]::NewGuid().ToString("N"))
   New-Item -ItemType Directory -Path $runDir | Out-Null
   ```

   macOS / Linux：

   ```bash
   RUN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/studywell-v2-phase2.XXXXXX")"
   ```

2. 在另一个临时目录检出 `feat/v2-fullstack` 的验收提交（记录 commit SHA），并将本分支 `SourceCode/backend/tests` 接入测试运行环境（具体叠加方式以验收时确认的方式为准），不修改实现文件。
3. 按对齐后的启动命令启动服务，并通过已确认的配置项把数据库路径指向临时目录中的 SQLite 文件（例如 `$runDir/studywell.sqlite3`）。确认服务启动成功且数据库文件出现在临时目录而不是仓库内。
4. 安装测试依赖：第一阶段依赖来自 `SourceCode/backend/tests/requirements-test.txt`；第二阶段若使用 `httpx` / `requests` 等 HTTP 客户端，将在与全栈实现对齐后补充进该依赖文件，仍只安装到临时虚拟环境。

### 5.3 运行真实接口测试

1. 启动服务后先访问健康检查端点（端点待对齐）确认可访问，再执行第二阶段 pytest 用例；测试通过真实 `HTTP` 请求访问 `feat/v2-fullstack` 的登录、学生业务、管理端与重置接口。
2. 验收用例需覆盖 [`docs/v2/api-acceptance-matrix.md`](api-acceptance-matrix.md) 第三节全部条目：游客访问与定位、不同学生数据隔离、学生调用管理接口被拒（`401` / `403` 按实际契约断言）、管理员动作与反馈、专注计时与 `accept` / `snooze` / `skip` 提醒流程、重复提交幂等、修改/删除纠错后统计重算、清空/重置示例与正常数据隔离、服务重启后的 SQLite 持久化。
3. 保存完整命令与原始输出（含通过/失败数量与失败堆栈）；若存在失败，保留失败用例并在验收矩阵中如实标记，不调整断言掩盖问题。

### 5.4 重启持久化测试方法

1. 在临时目录中固定一个 SQLite 文件路径（例如 `$runDir/studywell.sqlite3`），首次启动服务。
2. 通过真实接口登录并写入数据：用户与设置、会话、提醒、活动记录、反馈；记录各资源 ID、关键字段与统计接口返回值。
3. 停止服务进程并确认进程已退出；保持临时 SQLite 文件不变（不要删除、替换或重建目录）。
4. 使用**同一个临时 SQLite 文件路径**第二次启动服务，等待健康检查通过。
5. 重新登录并调用各查询接口与统计接口，断言数据与重启前一致：记录数量、字段、`breakCompletionRate` 等统计值不丢失、不变化。
6. 若由 pytest 编排，可在用例或夹具中通过真实子进程启动/停止服务，两次启动传入相同临时数据库路径，并在测试结束后清理 `$runDir`；切勿在两次启动之间删除数据库文件或在仓库目录生成数据库文件。
7. 测试结束后确认仓库 `git status` 中没有 SQLite 文件、日志或缓存等未跟踪产物。

### 5.5 第二阶段测试依赖说明

- 当前 `SourceCode/backend/tests/requirements-test.txt` 仅声明第一阶段 `pytest>=8.0`。
- 第二阶段真实接口测试所需 HTTP 客户端与辅助依赖，待 `feat/v2-fullstack` 明确提交与接口契约对齐后补充到同一依赖文件；安装时仍使用临时虚拟环境，不修改前端或后端实现依赖文件。

---

## 六、常见问题与数据边界提醒

1. **GitHub Pages 刷新 404**：静态原型使用 Hash 路由并配置 `base: '/studywell/'`，请通过 `https://adastra888.github.io/studywell/#/records` 这类完整地址访问，不要去掉 `#` 或 `/studywell/` 子路径。
2. **静态原型数据丢失**：数据保存在浏览器 `localStorage`；使用无痕窗口、更换浏览器/设备或清理站点数据后不会保留，这是静态原型的数据边界，不影响全栈版 SQLite 持久化验收。
3. **静态原型重置/清空是否影响正常记录**：不会。演示与正常数据分属 `studywell_demo_v1_*` 与 `studywell_user_v1_*` 前缀；清空后空数组持久化，刷新不会自动回填示例数据。
4. **pytest 缺失**：不要在仓库实现依赖中直接安装测试库；按第 4.2 节在仓库外创建临时虚拟环境安装 `requirements-test.txt` 后运行。
5. **测试产物污染仓库**：第一阶段测试数据库只写入 pytest `tmp_path`；若生成了 `.pytest_cache`，可加 `-p no:cacheprovider` 或运行后清理。第二阶段务必使用临时目录中的 SQLite 文件，结束后删除临时目录并检查 `git status`。
