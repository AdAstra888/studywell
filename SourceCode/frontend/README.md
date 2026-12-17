# StudyWell（学憩）前端工程说明（SourceCode/frontend）

本目录为《StudyWell：大学生自习健康管理系统》（学憩）第一轮可点击高保真原型 V1 的前端源代码。

## 技术栈

- **框架**：Vue 3（Composition API + `<script setup>`）+ TypeScript（strict 模式）
- **构建**：Vite 6（配置 `base: '/studywell/'`，适配 GitHub Pages 子路径部署）
- **路由**：Vue Router 4（`createWebHashHistory`，保证子路径直开与 F5 刷新无 404）
- **样式**：Tailwind CSS v4（响应式适配 390px 手机端与 1440px 桌面端）
- **图表**：Apache ECharts 5（按需引入 `echarts/core` 柱折混合图与环形图）

## 目录结构

```text
SourceCode/frontend/
├── index.html
├── vite.config.ts                # base: '/studywell/'
├── src/
│   ├── types/studywell.ts        # 领域类型与枚举（与 schema.sql / data-and-api.md 一致）
│   ├── data/mockData.ts          # 6 条内置微运动动作与近 7 天演示示例数据
│   ├── store/studywellStore.ts   # 状态机、防重幂等控制、双模式存储隔离与实时派生统计
│   ├── router/index.ts           # Hash 路由配置
│   ├── components/               # 柔和提醒浮卡、微运动跟练弹窗、记录/动作编辑弹窗、ECharts 封装
│   └── views/                    # 专注计时 / 微运动指导 / 记录与看板 / 模式与设置
```

## 本地运行与构建

需要 Node.js 20+（推荐 22 LTS）。

```bash
cd SourceCode/frontend
npm install
npm run dev      # 启动本地开发服务器
npm run build    # 执行 vue-tsc 类型检查 + 生产构建（输出到 dist/）
npm run preview  # 本地预览生产构建（访问 /studywell/）
```

## 双模式本地存储隔离

- **演示模式**：所有数据存储在 `studywell_demo_v1_*`（默认开启全链路加速：专注 10 秒、延后 5 秒、微运动 5 秒，初始示例达标率基准为 `6 / (6 + 3) = 66.7%`）。
- **正常模式**：所有数据存储在 `studywell_user_v1_*`（保留真实时长：默认专注 45 分钟、延后 5 分钟与动作标准时长）。
- 清空操作会显式写入 `[]` 持久化，刷新页面后仍保持空态，不会自动回填示例数据；演示数据重置仅作用于 `studywell_demo_v1_*`，不影响正常模式记录。
