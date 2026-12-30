# StudyWell（学憩）—— 大学生自习健康管理系统

《人机交互技术》（课程代码：`06029202`）第 26 组课程大作业项目。  
小组成员：张礼林、朱轩志、邱泳、郭志荣。  
当前系统代码封版基线：主分支 `c68b99a`（在线演示与本地运行均基于该代码版本）。

## 一、项目简介

**StudyWell（学憩）** 是一款围绕“健康第一”主题、面向高校大学生自习与长期面对屏幕场景设计的轻量化健康管理系统，提供四项核心功能与外观定制设置：

1. **专注学习计时**：提供待机书桌页与专注倒计时页，支持从预设时长档位中选择（正常模式专注 `25 / 45 / 60` 分钟、延后 `3 / 5 / 10` 分钟；演示模式专注 `5 / 10 / 15 / 30` 秒、延后 `3 / 5 / 10` 秒），支持暂停/继续、提前结束，并在专注或暂停态切换模式前弹窗保存当前进度、切回后手动恢复。
2. **低打扰久坐与护眼提醒**：专注到点后弹出非阻塞提醒浮卡，提供「接受并开始微运动」「跳过并继续专注」「延迟提醒」「仅跳过，不再计时」四种响应（延后不计入达标率分母，两种跳过均计入分母），并支持页面弹窗、提示音与系统通知开关。
3. **微运动指导与跟练**：内置 6 项适合宿舍与自习室的短时坐姿微运动（颈椎放松、20-20-20 护眼、坐姿肩背拉伸、手腕舒展、坐姿踝泵、4-4-4 深呼吸），配备统一风格的手绘风贴纸、逐步时长拆解、暂停冻结与步骤回看，并提供「仅看安静坐姿（5 项）」一键筛选。
4. **活动记录与健康统计看板**：展示整体休息达标率、累计专注时长、近 7 日专注与休息趋势图、微运动部位分布图，以及带 `专注 #N` 会话编号的专注记录与提醒日志，支持手动补录、编辑与删除。
5. **外观设置与可读性适配**：默认采用**奶油杏橙（`#D98252`）**，设置页支持 5 组预设配色（奶油杏橙、雾霾蓝、芋泥紫、干枯玫瑰、松石绿）、自定义取色器、浅色/深色模式与背景亮度微调；自定义配色时会自动检测并调整部分前景和背景色以保障可读性。

---

## 二、在线演示与运行模式说明

- **GitHub Pages 在线演示**：[https://adastra888.github.io/studywell/](https://adastra888.github.io/studywell/)
- **仓库地址**：[https://github.com/AdAstra888/studywell](https://github.com/AdAstra888/studywell)

首次打开在线演示无需登录，默认进入**演示模式**（默认 10 秒后出现休息提醒，延后 5 秒，微运动缩时 5 秒），之后浏览器会记住上次选择的模式。点击顶栏「正常模式」可切换至真实自习时长。

**两种运行形态与已知限制**：
- **在线静态演示（GitHub Pages）**：纯前端运行，数据保存在当前浏览器本地存储，不提供账号登录、管理后台或跨设备同步；专注、提醒与活动记录按模式分空间存储。
- **本地全栈服务（FastAPI + SQLite 3）**：提供账号注册/登录、服务端 SQLite 持久化与可选管理后台；登录后页面弹窗与提示音偏好跨模式共享，系统通知权限按浏览器、账号与模式保留。
- **浏览器限制提示**：网页处于后台或最小化时，定时触发可能受浏览器节流而延迟；关闭标签页后无法送达定时提醒。

---

## 三、开发环境与锁定依赖版本

| 层级 | 环境与精确版本（按 `package-lock.json` 与 `requirements.txt` 核实） |
| :--- | :--- |
| 操作系统与验证说明 | Windows 11 实测通过；提供 macOS / Linux 启动脚本（未实机复跑）；GitHub Actions 使用 `ubuntu-latest` 构建静态站 |
| 前端运行环境 | Node.js `22.x`（建议 `>= 22.13`，与 GitHub Actions CI 使用的 Node 22 及锁文件可选依赖声明一致） |
| 前端锁定核心包 | Vue `3.5.47`、Vue Router `4.6.5`、Vite `6.4.6`、TypeScript `5.7.3`、Tailwind CSS `4.3.5`、ECharts `5.6.0`、`lucide-vue-next` `0.475.0` |
| 后端运行环境 | **Python `>= 3.11`**（`fastapi==0.168.3` 与 `uvicorn==0.58.0` 要求 Python 3.11 及以上，历史实测版本为 `3.14.2`） |
| 后端锁定核心包 | `fastapi==0.168.3`、`uvicorn[standard]==0.58.0`、`PyJWT==2.15.1`、`bcrypt==5.1.0`、`httpx==0.29.0`、`pytest==9.2.0` |
| 数据库 | SQLite 3（Python 内置，免安装，默认自动初始化于 `SourceCode/backend/data/studywell.db`，无需安装 MySQL） |

---

## 四、依赖安装与本地运行步骤

### 方式一：本地一键启动全栈服务（在仓库根目录执行，二选一）

前置条件：已安装 `Node.js 22.x` 与 `Python 3.11+`（Windows 需可用 `python`，macOS / Linux 需可用 `python3` 与 `venv`），首次安装依赖需要联网（前端锁文件使用 `registry.npmmirror.com` 镜像源），且对仓库目录具有写权限。

- **Windows（PowerShell）**：
  ```powershell
  .\SourceCode\start_local.ps1
  # 如需强制重新构建前端（不重新安装已有依赖）：
  .\SourceCode\start_local.ps1 -Rebuild
  ```
- **macOS / Linux**：
  ```bash
  bash SourceCode/start_local.sh
  # 如需强制重新构建前端（不重新安装已有依赖）：
  bash SourceCode/start_local.sh --rebuild
  ```

启动后终端保持运行（按 `Ctrl+C` 停止），浏览器访问 `http://127.0.0.1:8000/studywell/`（可通过环境变量 `STUDYWELL_PORT` 调整端口）。若此前安装过旧版本依赖，请先按方式二显式重新安装，`-Rebuild` / `--rebuild` 仅重新构建前端产物。

### 方式二：分步安装依赖、测试与运行

以下各终端均**从仓库根目录出发**：

1. **终端 A — 构建前端（全栈与静态预览均需先执行）**：
   ```bash
   cd SourceCode/frontend
   npm ci
   npm run build
   ```
   - 如只需**纯静态本地预览**（不启动后端），继续在终端 A 运行 `npm run preview`，并访问终端输出的 `/studywell/` 地址（通常为 `http://localhost:4173/studywell/`）。
   - 如运行**本地全栈服务**，完成上面 `npm run build` 即可，无需运行 `npm run preview`。

2. **终端 B — 安装后端依赖、运行测试（可选）并启动全栈服务**：
   - **Windows（PowerShell）**：
     ```powershell
     cd SourceCode/backend
     python -m venv .venv
     .\.venv\Scripts\python.exe -m pip install -r requirements.txt
     .\.venv\Scripts\python.exe -m pytest tests -q
     .\.venv\Scripts\python.exe run.py
     ```
   - **macOS / Linux**：
     ```bash
     cd SourceCode/backend
     python3 -m venv .venv
     .venv/bin/python -m pip install -r requirements.txt
     .venv/bin/python -m pytest tests -q
     .venv/bin/python run.py
     ```
   后端启动后自动初始化 SQLite 数据库并监听本机回环地址，浏览器访问 `http://127.0.0.1:8000/studywell/`（全栈模式请勿访问 4173 预览端口）。

3. **管理员账号初始化（可选，无内置默认密码）**：
   已创建后端 `.venv` 后，从仓库根目录另开终端，先通过当前会话环境变量提供凭据（用户名 2–32 字符，密码至少 6 字符且 UTF-8 编码不超过 72 字节），再执行初始化并在完成后清除会话变量（Windows PowerShell 示例）：
   ```powershell
   cd SourceCode/backend
   $env:STUDYWELL_ADMIN_USERNAME = "admin_demo"
   $env:STUDYWELL_ADMIN_PASSWORD = "replace_with_your_password"
   .\.venv\Scripts\python.exe -m app.cli init-admin
   Remove-Item Env:STUDYWELL_ADMIN_USERNAME, Env:STUDYWELL_ADMIN_PASSWORD
   ```

---

## 五、仓库目录结构

```text
studywell/
├── README.md                          # 面向课程评审的项目总览、环境与运行说明
├── SourceCode/                        # 完整前后端源码、建表脚本与一键启动脚本
│   ├── db/schema.sql                  # 7 张核心业务表建表脚本
│   ├── backend/                       # FastAPI 后端、鉴权、路由与 54 项 pytest 测试
│   ├── frontend/                      # Vue 3 + TypeScript + Tailwind CSS + ECharts 前端工程
│   ├── start_local.ps1                # Windows 本地一键启动脚本
│   └── start_local.sh                 # macOS / Linux 本地一键启动脚本
├── Executable/                        # 在线部署入口与分场景快速体验路径说明
├── .github/workflows/deploy-pages.yml # GitHub Pages 静态构建与自动部署流程
├── hci-screens/                       # 界面迭代前后的桌面与手机对比截图
├── resources/                         # 早期原型说明与系统截图资料
├── docs/                              # 历史协作与阶段性过程记录（非最终封版测试报告）
└── deliverables/                      # 历史协作上传目录模板与占位说明（非最终课程提交包）
```
