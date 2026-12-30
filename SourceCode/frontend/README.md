# StudyWell（学憩）前端工程说明（SourceCode/frontend）

本目录为 **StudyWell（学憩）：大学生自习健康管理系统** 的 Vue 3 + TypeScript 前端源代码，支持 **后端持久化模式（FastAPI + SQLite 同源托管）** 与 **纯前端静态模式（无后端时自动降级体验）**。

## 技术栈

- **框架**：Vue 3（Composition API + `<script setup>`）+ TypeScript（strict 模式）
- **构建**：Vite 6（配置 `base: '/studywell/'`，同源托管与静态部署一致）
- **路由**：Vue Router 4（`createWebHashHistory`，保证子路径直开与 F5 刷新无 404）
- **样式**：Tailwind CSS v4（响应式适配 390px 手机端与 1440px 桌面端）
- **图表**：Apache ECharts 5（按需引入 `echarts/core` 柱折混合图与环形图）

## 目录结构

```text
SourceCode/frontend/
├── index.html
├── vite.config.ts                # base: '/studywell/'
├── src/
│   ├── api/client.ts             # 同源 /api/v1 客户端、健康探活与服务不可用统一处理
│   ├── types/studywell.ts        # 领域类型与认证/管理类型定义
│   ├── data/mockData.ts          # 6 条内置微运动动作与近 7 天演示示例基准
│   ├── store/studywellStore.ts   # 状态机、防重幂等、双模式隔离、后端持久化与静态模式兼容
│   ├── router/index.ts           # Hash 路由配置（含 /admin 管理员视图）
│   ├── components/               # 柔和提醒浮卡、微运动跟练弹窗、登录注册弹窗、记录/动作编辑弹窗、ECharts 封装
│   └── views/                    # 专注计时 / 微运动指导 / 记录与看板 / 模式与设置 / 系统管理后台
```

## 本地构建与开发

需要 Node.js 20+（推荐 22 LTS）。

```bash
cd SourceCode/frontend
npm ci
npm run build    # 执行 vue-tsc 类型检查 + 生产构建（输出到 dist/，供 FastAPI 同源托管）
npm run dev      # 本地纯前端开发预览
```

如需运行完整前后端持久化版本，请在仓库根目录执行 `.\SourceCode\start_local.ps1`（Windows）或 `bash SourceCode/start_local.sh`（macOS / Linux），随后访问 `http://127.0.0.1:8000/studywell/`。

## 后端持久化模式 vs 纯前端静态模式（显式入口区分）

- **后端持久化模式**：由 FastAPI 同源托管 `/studywell/` 时会在 HTML 中注入 `<meta name="studywell-runtime" content="backend" />` 显式入口标记，前端永久锁定在后端持久化模式，界面标识「后端持久化模式（数据实时保存到服务端数据库）」。支持访客免登录直开、学生账号注册/登录隔离与管理员后台（用户状态、动作库、用户反馈管理）。无论初始加载、页面刷新还是运行期间若 `/api/v1/health` 失败或服务中断，前端始终保持后端模式并展示离线告警横幅与「重试连接」按钮，拒绝一切写操作且绝不静默降级写入浏览器存储。
- **纯前端静态模式**：直接打开静态打包产物（例如 GitHub Pages 或 `npm run preview`，页面无后端入口标记）时进入纯前端静态模式，界面标识「纯前端静态模式（仅保存在当前浏览器）」，不发起后端请求并保留完整 V1 双模式独立存储体验。
