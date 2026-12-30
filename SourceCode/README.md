# 系统源代码目录（SourceCode）

本目录包含 **StudyWell（学憩）：大学生自习健康管理系统** 的完整前后端源代码与本地一键启动脚本。

## 目录结构

```text
SourceCode/
├── db/
│   └── schema.sql            # 7 张核心业务表建表脚本与外键/检查约束（实际运行 SQLite 3，MySQL 8 仅作语法设计目标未实机验证）
├── backend/
│   ├── requirements.txt      # Python 依赖清单（FastAPI / Uvicorn / PyJWT / bcrypt / httpx / pytest）
│   ├── run.py                # 本地回环启动入口（严格绑定 127.0.0.1）
│   └── app/                  # 数据库初始化与迁移、认证鉴权、业务 REST API、管理后台与静态托管
├── frontend/                 # Vue 3 + TypeScript + Tailwind CSS + ECharts 前端工程
├── start_local.ps1           # Windows PowerShell 本地一键启动脚本
└── start_local.sh            # macOS / Linux 本地一键启动脚本
```

## 本地一键启动（仅本机 127.0.0.1 回环访问）

环境要求：**Python 3.11+**（`fastapi==0.168.3` 与 `uvicorn==0.58.0` 要求 3.11 及以上，实测 3.14.2）、**Node.js 22.x**（建议 `>= 22.13`）。请在**仓库根目录**执行以下任一命令：

- **Windows（PowerShell）**：
  ```powershell
  .\SourceCode\start_local.ps1
  # 如需强制重新构建前端（不重装已有依赖）：
  .\SourceCode\start_local.ps1 -Rebuild
  ```
- **macOS / Linux**：
  ```bash
  bash SourceCode/start_local.sh
  # 如需强制重新构建前端（不重装已有依赖）：
  bash SourceCode/start_local.sh --rebuild
  ```

启动成功后，浏览器访问 `http://127.0.0.1:8000/studywell/`（端口可通过环境变量 `STUDYWELL_PORT` 自定义）。后端与前端同源部署，所有数据持久化保存在本地 SQLite 数据库文件（默认位于 `SourceCode/backend/data/studywell.db`，已在 `.gitignore` 中忽略）。

## 管理员账号初始化（无默认硬编码密码）

系统不内置任何默认管理员密码，请在创建后端虚拟环境后，通过当前会话环境变量显式初始化管理员账号（用户名 2–32 字符，密码至少 6 字符且 UTF-8 编码不超过 72 字节）：

```powershell
cd SourceCode/backend
$env:STUDYWELL_ADMIN_USERNAME = "admin_demo"
$env:STUDYWELL_ADMIN_PASSWORD = "replace_with_your_password"
.\.venv\Scripts\python.exe -m app.cli init-admin
Remove-Item Env:STUDYWELL_ADMIN_USERNAME, Env:STUDYWELL_ADMIN_PASSWORD
```

## 运行模式说明（显式入口区分）

- **后端持久化模式（FastAPI 同源入口）**：由 FastAPI 托管 `/studywell/` 时会在返回的页面 `<head>` 中显式注入 `<meta name="studywell-runtime" content="backend" />` 标记，前端据此永久锁定为后端持久化模式。所有专注会话、提醒日志、微运动打卡、设置、示例初始化状态、反馈与管理操作均实时持久化至服务端 SQLite 数据库；即使刷新页面时 `/api/v1/health` 暂不可达或运行期间本地服务中断，页面也**绝不会**静默降级到浏览器本地存储，而是持续展示断连告警横幅与「重试连接」按钮并拒绝伪造成功保存。
- **纯前端静态模式（静态构建入口）**：直接打开未注入后端标记的静态打包页面（如 GitHub Pages 或 `vite preview`）时进入纯前端静态体验模式，不发起 `/api/v1/*` 请求，保留完整浏览器本地存储体验。
