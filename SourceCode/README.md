# 系统源代码目录（SourceCode）

本目录包含 **StudyWell（学憩）：大学生自习健康管理系统** 的完整前后端源代码与本地一键启动脚本。

## 目录结构

```text
SourceCode/
├── db/
│   └── schema.sql            # 7 张核心业务表建表脚本与外键/检查约束（兼容 SQLite 3 与 MySQL 8）
├── backend/
│   ├── requirements.txt      # Python 依赖清单（FastAPI / Uvicorn / PyJWT / bcrypt / httpx / pytest）
│   ├── run.py                # 本地回环启动入口（严格绑定 127.0.0.1）
│   └── app/                  # 数据库初始化与迁移、认证鉴权、业务 REST API、管理后台与静态托管
├── frontend/                 # Vue 3 + TypeScript + Tailwind CSS + ECharts 前端工程
├── start_local.ps1           # Windows PowerShell 本地一键启动脚本
└── start_local.sh            # macOS / Linux 本地一键启动脚本
```

## 本地一键启动（仅本机 127.0.0.1 回环访问）

环境要求：Python 3.10+、Node.js 20+。

- **Windows（PowerShell）**：
  ```powershell
  .\SourceCode\start_local.ps1
  # 如需强制重新构建前端：
  .\SourceCode\start_local.ps1 -Rebuild
  ```
- **macOS / Linux**：
  ```bash
  bash SourceCode/start_local.sh
  # 如需强制重新构建前端：
  bash SourceCode/start_local.sh --rebuild
  ```

启动成功后，浏览器访问 `http://127.0.0.1:8000/studywell/`（端口可通过环境变量 `STUDYWELL_PORT` 自定义）。后端与前端同源部署，所有数据持久化保存在本地 SQLite 数据库文件（默认位于 `SourceCode/backend/data/studywell.db`，已在 `.gitignore` 中忽略）。

## 管理员账号初始化（无默认硬编码密码）

系统不内置任何默认管理员密码，请在本地运行前通过以下任一方式显式初始化管理员账号：

1. **命令行初始化**：
   ```powershell
   cd SourceCode/backend
   .\.venv\Scripts\python.exe -m app.cli init-admin --username <你的管理员用户名> --password <至少6位强密码>
   ```
2. **通过环境变量启动时自动初始化**：设置 `STUDYWELL_ADMIN_USERNAME` 与 `STUDYWELL_ADMIN_PASSWORD` 后再启动后端服务。

## 运行模式说明

- **后端持久化模式**：当通过 FastAPI 同源访问且 `/api/v1/health` 正常响应时，前端自动进入后端持久化模式，所有专注会话、提醒日志、微运动打卡、设置、反馈与管理操作均实时持久化至服务端 SQLite 数据库；若运行期间本地服务中断，页面将明确提示服务暂不可用且不会静默降级写入本地存储。
- **纯前端静态模式**：当仅打开静态打包页面（如 GitHub Pages）且无后端服务响应时，自动切换为纯前端静态体验模式。
