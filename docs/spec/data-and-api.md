# StudyWell（学憩）数据与接口契约（v1）

> 适用版本：v1（第一轮可运行网页版）
>
> 对应实现文件：
> - 建表脚本：[`SourceCode/db/schema.sql`](../../SourceCode/db/schema.sql)
> - TypeScript 类型：[`SourceCode/frontend/src/types/studywell.ts`](../../SourceCode/frontend/src/types/studywell.ts)
> - 动作库与示例数据：[`SourceCode/frontend/src/data/mockData.ts`](../../SourceCode/frontend/src/data/mockData.ts)

---

## 一、通用约定

### 1.1 命名与映射

- 数据库表名、列名使用 `snake_case`；REST 接口 JSON 与 TypeScript 类型使用 `camelCase`。
- 所有主键 `id` 为应用侧生成的字符串（`VARCHAR(64)`），不使用自增列；前端本地存储与后端数据库共用同一套 ID。
- 数据库 `steps_json` 以 JSON 数组文本存储，接口与 TS 中以 `string[]` 暴露（字段名 `steps`）。
- 数据库 `DATETIME` 统一按 UTC 存储；接口层时间字段统一为 ISO 8601 字符串（含时区偏移，推荐 UTC，如 `2026-12-17T12:00:00.000Z`）。
- 统计日 `DailyStats.date` 统一按 **Asia/Shanghai（UTC+8）自然日** 切分，格式 `YYYY-MM-DD`。

### 1.2 时间单位（必须严格区分）

| 类别 | 字段 | 单位 | 默认值 / 示例 | 说明 |
| :--- | :--- | :--- | :--- | :--- |
| 专注时长（会话、统计） | `plannedFocusSeconds`、`elapsedFocusSeconds`、`focusSeconds` | 秒 `seconds` | 2700（45 分钟） | 会话与统计统一用秒，避免小数 |
| 微运动动作时长 | `durationSeconds`、`demoDurationSeconds` | 秒 `seconds` | 动作标准时长 20~60；加速 5 | 正常模式用 `durationSeconds`；演示模式用 `demoDurationSeconds` 倒计时 |
| 正常模式设置 | `normalFocusMinutes`、`normalSnoozeMinutes` | 分钟 `minutes` | 45、5 | 设置项以分钟录入，计算前换算为秒 |
| 演示模式设置 | `demoFocusSeconds`、`demoSnoozeSeconds` | 秒 `seconds` | 10、5 | 演示加速参数，界面需标注单位 |
| 提醒延后与微运动实际时长 | `durationSeconds`（活动记录） | 秒 `seconds` | 演示模式 5；正常模式 20~60 | 记录实际计时秒数 |
| 时间戳 | `startedAt`、`endedAt`、`triggeredAt`、`respondedAt`、`completedAt`、`createdAt`、`updatedAt` | ISO 8601 | `2026-12-17T12:00:00.000Z` | 数据库存 UTC `DATETIME`，接口传 ISO 8601 |
| 统计日 | `DailyStats.date` | 日期字符串 | `2026-12-17` | UTC+8 自然日 |

> 换算关系：`normalFocusMinutes * 60` → 会话 `plannedFocusSeconds`；`normalSnoozeMinutes * 60` → 延后倒计时秒数；`demoFocusSeconds` / `demoSnoozeSeconds` 直接作为秒使用。

### 1.3 枚举定义（数据库 CHECK、TS 联合类型、接口 JSON 三处一致）

| 枚举 | 取值 | 说明 |
| :--- | :--- | :--- |
| `AppMode` / `RecordSource`（`source`） | `demo`、`normal` | `demo` 演示示例数据；`normal` 正常记录数据，二者存储与统计完全隔离 |
| `StudySessionStatus` | `idle`、`running`、`paused`、`completed`、`ended` | 未开始、专注中、已暂停、倒计时走完正常完成、用户手动结束 |
| `ReminderAction` | `accept`、`snooze`、`skip` | 接受并进入微运动、延后稍后再提醒、跳过（不记完成） |
| `ExerciseCategory` | `cervical`、`eye`、`shoulder`、`wrist`、`ankle`、`breathing` | 颈椎放松、护眼放松、肩背拉伸、手腕舒展、踝泵踮脚、呼吸调节 |

专注会话状态流转（终态不可自动回退）：

| 当前状态 | 事件 | 下一状态 | 说明 |
| :--- | :--- | :--- | :--- |
| `idle` | 开始专注 | `running` | 记录 `startedAt` |
| `running` | 暂停 | `paused` | 记录已专注秒数，暂停期间不计时 |
| `paused` | 继续 | `running` | 从暂停处继续累计 `elapsedFocusSeconds` |
| `running` | 倒计时归零 | `completed` | 写入 `endedAt`，`elapsedFocusSeconds` 为计划专注秒数 |
| `running` / `paused` | 手动结束 | `ended` | 写入 `endedAt`，`elapsedFocusSeconds` 为实际有效专注秒数 |
| `completed` / `ended` | — | 终态 | 如需修正请删除后重建（纠错） |

---

## 二、数据模型与关系

### 2.1 实体关系总览

```text
user (1) ── (1) user_setting
user (1) ── (N) study_session
user (1) ── (N) reminder_log
user (1) ── (N) activity_record
user (1) ── (N) user_feedback

study_session (1) ── (N) reminder_log
reminder_log  (1) ── (0..1) activity_record   [activity_record.reminder_id 唯一]
exercise_item (1) ── (N) activity_record
```

### 2.2 数据表职责与关键约束

| 表名 | 对应 TS 接口 | 职责 | 关键约束 |
| :--- | :--- | :--- | :--- |
| `user` | `User` | 用户基本信息 | 主键 `id` |
| `user_setting` | `UserSetting` | 用户设置（演示 / 正常模式时间参数、提醒与声音开关） | `user_id` 主键兼外键，与 `user` 一对一，级联删除 |
| `exercise_item` | `ExerciseItem` | 微运动动作库（v1 内置 6 条） | `category` 枚举校验；`steps_json` 存步骤 JSON 数组 |
| `study_session` | `StudySession` | 每次专注会话的状态与时长 | `source` / `status` 枚举校验；按用户与来源建索引 |
| `reminder_log` | `ReminderLog` | 每轮休息提醒的用户动作记录 | 唯一约束 `(session_id, round_no, attempt_no)` 防重复记录同一轮同一次提醒；`session_id` 外键 `ON DELETE CASCADE` |
| `activity_record` | `ActivityRecord` | 完成的微运动记录 | 唯一约束 `(reminder_id)` 防同一提醒重复记账；`session_id`、`reminder_id` 均可空且外键均为 `ON DELETE SET NULL`；`exercise_title` 为完成时标题快照 |
| `user_feedback` | `UserFeedback` | 用户使用反馈与评分 | `rating` 允许为空，取值 1~5；`source` 枚举校验 |

### 2.3 业务数据关系说明

1. **专注 → 提醒**：一次专注会话（`study_session`）正常完成（`completed`）或手动结束（`ended`）后，按设置进入休息提醒。同一会话可以有多轮提醒（`roundNo` 从 1 递增）；在同一轮提醒中，用户选择「延后」后会在延后时长结束后再次提醒，此时 `attemptNo` 递增（1、2、3…），`roundNo` 保持不变。
2. **提醒 → 微运动记录**：用户选择 `accept` 后进入微运动倒计时，倒计时完成才写入一条 `activity_record`，并与该提醒的 `id` 关联（`reminderId`）。同一 `reminderId` 最多对应一条完成记录，因此连点「完成」或重复提交不会产生多条记录。
3. **跳过与延后**：`skip` 只写入 `reminder_log`（`action='skip'`），**不会**生成 `activity_record`，不增加完成次数；`snooze` 只写入 `reminder_log`（`action='snooze'`），也不生成活动记录，不计入休息达标率分母。
4. **动作库快照**：`activity_record.exercise_id` 外键指向 `exercise_item.id`，同时保存 `exercise_title` 快照，动作库后续调整文案时历史记录仍能正确显示。
5. **纠错联动**：看板统计（`DailyStats`）不单独落库，而是由 `study_session`、`reminder_log`、`activity_record` 明细实时派生。修改或删除活动记录、删除提醒、删除会话后，看板与列表必须立即重算并刷新。
6. **数据隔离**：`study_session`、`reminder_log`、`activity_record`、`user_feedback` 均带 `source` 字段（`demo` / `normal`），所有列表与统计查询都必须同时按 `userId` 与 `source` 过滤，禁止混算。

### 2.4 删除专注会话的级联删除语义与前后端一致规则

删除一条专注会话（`DELETE /api/v1/sessions/{id}` 或前端本地存储适配层删除会话）时，必须同时满足以下数据库外键语义与前端行为，二者不允许出现分歧：

| 外键 / 字段 | 约束或类型 | 删除 `study_session` 后的结果 |
| :--- | :--- | :--- |
| `reminder_log.session_id` → `study_session.id` | `ON DELETE CASCADE` | 该会话关联的所有 `reminder_log` 被级联删除（对应的跳过 / 延后次数随之从统计中移除） |
| `activity_record.session_id` → `study_session.id` | `ON DELETE SET NULL`（列可空） | `activity_record` 保留，`session_id` 置为 `NULL` |
| `activity_record.reminder_id` → `reminder_log.id` | `ON DELETE SET NULL`（列可空） | `activity_record` 保留，被删提醒对应的 `reminder_id` 同步置为 `NULL`，**禁止**留下指向已删提醒的悬空 `reminder_id` |
| `activity_record.completed_at` / `duration_seconds` / `exercise_id` / `exercise_title` 等 | 保留原值 | 活动记录及其统计不丢失，仍计入已完成次数与休息达标率 |

**核心结果（`SourceCode/db/schema.sql` 已按此定义）：**

- 删除 `study_session` 后：`study_session` 行数为 0；该会话的 `reminder_log` 行数为 0；关联的 `activity_record` 仍保留且行数不变，其 `session_id = NULL` 且 `reminder_id = NULL`。
- 活动记录保留 `completed_at`（非空）时，仍计入 `DailyStats.completedBreakCount` 与 `breakCompletionRate` 分子；被删会话的专注时长不再计入 `focusSeconds`，被级联删除提醒的 `skip` / `snooze` 不再计入对应次数。
- `activity_record.session_id` 与 `activity_record.reminder_id` 均声明为可空（`VARCHAR(64) NULL`），对应 TypeScript / API 字段为 `sessionId: string | null`、`reminderId: string | null`；`UNIQUE (reminder_id)` 在 MySQL 8 与 SQLite 中均允许多个 `NULL` 并存，因此将多条记录置空不会触发唯一键冲突。

**前后端一致规则：**

1. **前端本地存储适配层**：删除会话时必须原子地完成三步并持久化：① 从 `sessions` 移除该会话；② 从 `reminders` 移除所有 `sessionId === 被删会话 id` 的提醒；③ 遍历 `activities`，凡是 `sessionId === 被删会话 id` **或** `reminderId` 属于上述被删提醒 id 的记录，同时写入 `sessionId: null`、`reminderId: null` 并更新 `updatedAt`。禁止只把 `sessionId` 置空而保留指向已删提醒的 `reminderId`。
2. **删除单条提醒**：若界面或接口支持删除单条提醒日志，同样必须将引用该提醒的 `activity_record.reminderId` 置为 `null`（`sessionId` 保持不变），活动记录与完成统计保留。
3. **后端与数据库**：外键约束自动完成上述级联删除与置空；`DELETE /api/v1/sessions/{id}` 与 `DELETE /api/v1/reminders/{id}` 均返回 `204`（幂等），调用方按同一语义刷新本地列表与看板。
4. **读接口与统计**：接口返回的活动记录允许 `sessionId: null`、`reminderId: null`；列表接口按可空字段正常展示；统计以 `completed_at IS NOT NULL` 判断是否完成，不因关联字段置空而丢失完成次数。

---

## 三、REST 接口契约

### 3.1 基本约定

- 基础路径：`/api/v1`
- 数据格式：`application/json; charset=utf-8`
- 字段命名：与 `studywell.ts` 接口字段完全一致（`camelCase`），实体字段见 §5.3 映射表。
- 成功响应：直接返回资源对象或数组（无额外包裹层）。
- 错误响应统一格式：

```json
{
  "error": {
    "code": "INVALID_ARGUMENT",
    "message": "normalFocusMinutes 必须在 1~180 之间"
  }
}
```

- 常用状态码：`200` 查询/更新成功或幂等命中已存在记录；`201` 创建成功；`204` 删除成功；`400` 参数校验失败；`404` 资源不存在；`409` 状态流转冲突；`500` 服务内部错误。
- v1 前端可在纯本地模式（`localStorage`）运行，本地存储适配层与下列接口保持相同字段、枚举与语义；接入后端时按本契约实现即可平滑替换。

### 3.2 用户设置

#### GET `/api/v1/users/{userId}/setting`

返回该用户的 `UserSetting`（`200`）。未初始化时由服务端按默认值创建后返回。

```json
{
  "userId": "demo-user",
  "normalFocusMinutes": 45,
  "normalSnoozeMinutes": 5,
  "demoFocusSeconds": 10,
  "demoSnoozeSeconds": 5,
  "reminderEnabled": true,
  "soundEnabled": true,
  "updatedAt": "2026-12-17T12:00:00.000Z"
}
```

#### PUT `/api/v1/users/{userId}/setting`

整体更新可修改字段（六个字段均必填），返回更新后的 `UserSetting`。范围校验：`normalFocusMinutes` 1~180、`normalSnoozeMinutes` 1~60、`demoFocusSeconds` 1~600、`demoSnoozeSeconds` 1~300（与 `schema.sql` 的 CHECK 约束一致）；`updatedAt` 由服务端生成。

```json
{
  "normalFocusMinutes": 45,
  "normalSnoozeMinutes": 5,
  "demoFocusSeconds": 10,
  "demoSnoozeSeconds": 5,
  "reminderEnabled": true,
  "soundEnabled": true
}
```

### 3.3 微运动动作库

#### GET `/api/v1/exercises`

返回 `ExerciseItem[]`（`200`），包含内置动作（`isBuiltIn: true`）；`steps` 为字符串数组。v1 内置 6 条动作，与 `DEFAULT_EXERCISES` 一致，不受示例 / 正常数据重置影响。

### 3.4 专注会话

#### GET `/api/v1/sessions?userId={userId}&source={demo|normal}&from={YYYY-MM-DD}&to={YYYY-MM-DD}`

- `userId`、`source` 必填；`from`、`to` 可选（按 `createdAt` 的 UTC+8 自然日过滤，含首尾）。
- 返回 `StudySession[]`（`200`），按 `createdAt` 倒序。

#### POST `/api/v1/sessions`

创建并开始一次专注会话，成功返回 `201` 与完整 `StudySession`。`id` 可由客户端生成（推荐 UUID）以保证幂等；同一 `id` 重复提交返回 `200` 与已存在记录，不新增第二条。

```json
{
  "id": "a7f0c2d1-6b0e-4f0e-9d8a-6f3f3c0e1a11",
  "userId": "demo-user",
  "source": "demo",
  "status": "running",
  "plannedFocusSeconds": 10,
  "elapsedFocusSeconds": 0,
  "startedAt": "2026-12-17T12:00:00.000Z"
}
```

#### PATCH `/api/v1/sessions/{id}`

更新会话状态与已专注时长，请求体为以下字段的任意子集：`status`、`elapsedFocusSeconds`、`startedAt`、`endedAt`。状态流转须符合 §1.3 表格，非法流转返回 `409`（`INVALID_TRANSITION`）；成功返回 `200` 与更新后的 `StudySession`。服务端同时刷新 `updatedAt`。

```json
{
  "status": "paused",
  "elapsedFocusSeconds": 7
}
```

#### DELETE `/api/v1/sessions/{id}`

删除会话用于纠错，返回 `204`（幂等：不存在也返回 `204`）。数据库外键与前端本地存储适配层必须保持一致的删除语义（详见 §2.4）：

- 级联删除该会话关联的 `reminder_log`（其中的跳过 / 延后统计随之移除）；
- 保留关联的 `activity_record` 及其 `completedAt`、`durationSeconds` 等统计字段（已完成休息次数与达标率分子不变）；
- 将受影响活动记录的 `sessionId` 与 `reminderId` **同步置为 `null`**，杜绝残留指向已删会话或已删提醒的悬空引用。

如需同时修正完成记录，请另行修改或删除对应活动记录。

### 3.5 提醒日志

#### GET `/api/v1/reminders?userId={userId}&source={demo|normal}&sessionId={sessionId}&from={YYYY-MM-DD}&to={YYYY-MM-DD}`

- `userId`、`source` 必填；`sessionId`、`from`、`to` 可选（日期过滤按 `triggeredAt` 的 UTC+8 自然日）。
- 返回 `ReminderLog[]`（`200`），按 `triggeredAt` 倒序。

#### POST `/api/v1/reminders`

记录一次提醒响应动作，成功返回 `201` 与完整 `ReminderLog`。

- 幂等键：`(sessionId, roundNo, attemptNo)`。重复提交同一组合时返回 `200` 与已存在记录，不重复写入、不重复计数。
- 延后：提交 `action: "snooze"` 的记录后，前端在 `demoSnoozeSeconds`（演示）或 `normalSnoozeMinutes * 60`（正常）秒后再次弹出提醒；再次响应时 `roundNo` 不变、`attemptNo` 加 1。
- 接受：`action: "accept"` 仅记录提醒响应，不在此时生成活动记录；微运动倒计时完成后另行提交 `POST /activities`。
- 跳过：`action: "skip"` 仅记录提醒响应，不生成活动记录。

```json
{
  "id": "3d7e5b5a-2f0d-4d2c-9a1e-8a4b6c7d8e90",
  "userId": "demo-user",
  "sessionId": "a7f0c2d1-6b0e-4f0e-9d8a-6f3f3c0e1a11",
  "source": "demo",
  "roundNo": 1,
  "attemptNo": 1,
  "action": "snooze",
  "triggeredAt": "2026-12-17T12:00:10.000Z",
  "respondedAt": "2026-12-17T12:00:15.000Z"
}
```

#### DELETE `/api/v1/reminders/{id}`

删除单条提醒日志用于纠错，返回 `204`（幂等：不存在也返回 `204`）。引用该提醒的 `activity_record` 保留且其 `reminderId` 置为 `null`（`sessionId` 保持不变），完成次数与活动记录不丢失；语义与数据库外键 `ON DELETE SET NULL` 及 §2.4 一致。

### 3.6 活动记录

#### GET `/api/v1/activities?userId={userId}&source={demo|normal}&from={YYYY-MM-DD}&to={YYYY-MM-DD}`

- `userId`、`source` 必填；`from`、`to` 可选（按 `completedAt` 的 UTC+8 自然日过滤；`completedAt` 为空的记录按 `createdAt` 归属且不计完成次数）。
- 返回 `ActivityRecord[]`（`200`），按 `completedAt` 倒序（空值靠后）。

#### POST `/api/v1/activities`

微运动倒计时完成后创建完成记录，成功返回 `201` 与完整 `ActivityRecord`。

- 防重复记账：同一 `id` 或同一非空 `reminderId` 重复提交时，返回 `200` 与已存在记录，不新增第二条。
- `durationSeconds` 为实际完成计时秒数：演示模式为加速后的实际秒数（如 `demoDurationSeconds = 5`），正常模式为动作实际秒数。

```json
{
  "id": "b1c2d3e4-5f60-4a7b-8c9d-0e1f2a3b4c5d",
  "userId": "demo-user",
  "source": "demo",
  "sessionId": "a7f0c2d1-6b0e-4f0e-9d8a-6f3f3c0e1a11",
  "reminderId": "3d7e5b5a-2f0d-4d2c-9a1e-8a4b6c7d8e90",
  "exerciseId": "ex_eye_20_20_20",
  "exerciseTitle": "20-20-20 护眼",
  "startedAt": "2026-12-17T12:00:25.000Z",
  "completedAt": "2026-12-17T12:00:30.000Z",
  "durationSeconds": 5
}
```

#### PATCH `/api/v1/activities/{id}`

纠错修改，请求体为以下字段的任意子集：`exerciseId`、`exerciseTitle`、`startedAt`、`completedAt`、`durationSeconds`。

- 若修改 `exerciseId` 且未传 `exerciseTitle`，服务端/本地适配层同步更新为对应动作标题。
- 若 `completedAt` 设为 `null`，该记录不再计入完成次数与达标率分子。
- 校验 `durationSeconds >= 0`、`completedAt` 不早于 `startedAt`；成功返回 `200` 与更新后的 `ActivityRecord`，并刷新 `updatedAt`。

#### DELETE `/api/v1/activities/{id}`

删除活动记录用于纠错，返回 `204`（幂等：不存在也返回 `204`）。删除后完成次数、达标率与趋势图立即重算；若删除后达标率分母为 0，接口按 §4.2 返回 `null`。

### 3.7 每日统计

#### GET `/api/v1/stats/daily?userId={userId}&source={demo|normal}&from={YYYY-MM-DD}&to={YYYY-MM-DD}`

- `userId`、`source` 必填；`from`、`to` 为必填时的查询区间（含首尾，UTC+8 自然日）；省略时默认为最近 7 天（`to` = 今天，`from` = 今天往前 6 天）。
- 返回 `DailyStats[]`（`200`），**必须连续覆盖区间内每一天**；无记录的日期也要返回，数值字段为 `0`，`breakCompletionRate` 为 `null`。按 `date` 升序。

```json
[
  {
    "date": "2026-12-11",
    "focusSeconds": 2700,
    "focusSessionCount": 1,
    "completedBreakCount": 1,
    "skippedBreakCount": 0,
    "snoozedBreakCount": 0,
    "breakCompletionRate": 1
  },
  {
    "date": "2026-12-12",
    "focusSeconds": 3600,
    "focusSessionCount": 1,
    "completedBreakCount": 0,
    "skippedBreakCount": 1,
    "snoozedBreakCount": 0,
    "breakCompletionRate": 0
  },
  {
    "date": "2026-12-13",
    "focusSeconds": 0,
    "focusSessionCount": 0,
    "completedBreakCount": 0,
    "skippedBreakCount": 0,
    "snoozedBreakCount": 0,
    "breakCompletionRate": null
  }
]
```

### 3.8 用户反馈

#### GET `/api/v1/feedbacks?userId={userId}&source={demo|normal}`

返回 `UserFeedback[]`（`200`），按 `createdAt` 倒序；`userId` 可选（管理场景），`source` 必填。

#### POST `/api/v1/feedbacks`

提交反馈，返回 `201` 与完整 `UserFeedback`。`content` 必填且去除空白后不超过 1000 字；`rating` 可为 `null` 或 1~5 的整数；`source` 必填。

```json
{
  "userId": "normal-user",
  "source": "normal",
  "rating": 5,
  "content": "提醒很温和，微运动在宿舍也能做。"
}
```

### 3.9 独立重置与清空（服务端接口）

#### POST `/api/v1/users/{userId}/data/reset`

请求体：

```json
{
  "source": "demo",
  "action": "reseed"
}
```

| `source` | `action` | 行为 |
| :--- | :--- | :--- |
| `demo` | `reseed` | 仅删除并重建该用户 `source='demo'` 的示例数据（恢复为与 `INITIAL_DEMO_*` 等价的近 7 天数据），并将该用户示例数据状态标记为 `seeded`；设置恢复口径区分专用访客与常规账户：① 专用访客 `demo-user` 恢复完整 `DEFAULT_DEMO_SETTINGS`（含 `demoFocusSeconds=10`、`demoSnoozeSeconds=5`、`normalFocusMinutes=45`、`normalSnoozeMinutes=5`、`reminderEnabled=true`、`soundEnabled=true`）；② 常规注册账户（`userId != 'demo-user'`）因单行 `user_setting` 跨模式共享，**仅重置演示专属时长**（`demoFocusSeconds=10`、`demoSnoozeSeconds=5`），**严格保留** `normalFocusMinutes`、`normalSnoozeMinutes` 及跨模式共享偏好 `reminderEnabled`、`soundEnabled`；**不影响** `normal` 数据 |
| `demo` | `clear` | 仅删除该用户 `source='demo'` 的会话、提醒、活动记录、反馈，并将该用户服务端示例数据状态持久化标记为 `cleared`，不重新播种，返回空数据集（设置保持当前值）；跨服务重启与新浏览器登录仍保持空态；**不影响** `normal` 数据 |
| `normal` | `clear` | 仅删除该用户 `source='normal'` 的会话、提醒、活动记录、反馈（设置保持当前值）；**不影响** `demo` 数据 |
| 其他组合 | — | 返回 `400`（`INVALID_RESET_ACTION`），不产生任何修改 |

#### GET `/api/v1/users/{userId}/demo-state`

返回该用户在服务端持久化的演示示例初始化状态（`200`），用于跨服务重启与新浏览器登录时准确区分「从未初始化（`uninitialized`）」「已播种（`seeded`）」与「用户已显式清空（`cleared`）」，避免已清空示例数据在新浏览器或重启后被自动回填：

```json
{
  "userId": "usr_example",
  "demoDataState": "cleared"
}
```

成功返回 `200`：

```json
{
  "ok": true,
  "source": "demo",
  "action": "reseed"
}
```

> 前端纯本地模式无需调用该接口，直接按 §5 的前缀规则操作 `localStorage` 即可，界面语义必须与上表一致。

---

## 四、统计口径与派生字段映射

### 4.1 统计日与时间窗口

- 统计日按 **Asia/Shanghai（UTC+8）** 自然日切分：某日区间为当日 `00:00:00`（含）至次日 `00:00:00`（不含）。
- `GET /stats/daily` 的 `from`、`to` 均含首尾；区间内每一天都必须出现在返回数组中，无记录日补零且 `breakCompletionRate` 为 `null`。
- 前端本地聚合同样以 UTC+8 计算日期键；后端按 UTC 存储的时间戳在聚合前换算到 UTC+8。

### 4.2 指标定义与派生字段映射

| `DailyStats` 字段 | 数据来源 | 计算口径 |
| :--- | :--- | :--- |
| `date` | 派生 | UTC+8 自然日，`YYYY-MM-DD` |
| `focusSeconds` | `study_session` | 当日 `ended_at` 落在该自然日、`status IN ('completed','ended')` 且 `elapsed_focus_seconds > 0` 的会话 `elapsed_focus_seconds` 之和；`idle` / `running` / `paused` 不计入 |
| `focusSessionCount` | `study_session` | 上述会话的条数 |
| `completedBreakCount` | `activity_record` | 当日 `completed_at` 落在该自然日且 `completed_at IS NOT NULL` 的活动记录条数（由提醒「接受」后完成微运动产生；删除会话或提醒后保留下来的记录即使 `session_id` / `reminder_id` 为 `NULL` 仍计入） |
| `skippedBreakCount` | `reminder_log` | 当日 `triggered_at` 落在该自然日且 `action = 'skip'` 的记录条数 |
| `snoozedBreakCount` | `reminder_log` | 当日 `triggered_at` 落在该自然日且 `action = 'snooze'` 的记录条数（仅展示，不计入达标率分母） |
| `breakCompletionRate` | 派生 | 见下方公式；`0~1` 小数（界面乘以 100 并保留 1 位小数显示为百分比）；分母为 0 时为 `null` |

**休息达标率公式（必须严格实现）：**

```text
单日：breakCompletionRate = completedBreakCount / (completedBreakCount + skippedBreakCount)
区间：区间达标率 = ΣcompletedBreakCount / (ΣcompletedBreakCount + ΣskippedBreakCount)
```

- 分母 = 已完成休息次数 + 跳过次数；**延后（snooze）不计入分母**。
- 区间达标率必须按「区间合计完成数 / 区间合计（完成数 + 跳过数）」计算，**禁止**对每日达标率取简单平均。
- 用户点击「接受」但中途退出、未完成微运动（没有对应 `activity_record`）：既不计入分子，也不计入分母。
- 跳过（`skip`）：只计入 `skippedBreakCount` 与分母，绝不生成活动记录、不增加完成次数。
- **分母为 0（`completedBreakCount + skippedBreakCount === 0`）**：`breakCompletionRate` 必须返回 `null`；界面必须显示「暂无数据」或「—」，禁止显示 `0%` 或 `100%`。
- **整体空态**：当所选区间内所有日期都满足 `focusSeconds = 0` 且 `completedBreakCount + skippedBreakCount + snoozedBreakCount = 0` 时，看板趋势图显示空数据状态提示（如「暂无记录」），不绘制全 0 假趋势线；单个日期为 0 而区间内其他日期有数据时，仍按连续日期正常绘制。
- 看板上的「今日专注」= 当日 `focusSeconds`；「累计完成休息」= 区间 `ΣcompletedBreakCount`；「总体达标率」按上述区间公式计算，分母为 0 时同样显示「暂无数据」。
- 所有看板指标必须由明细实时派生，修改或删除活动记录后立即联动重算，不存在独立统计缓存表。
- 删除专注会话或提醒后保留的活动记录不受关联字段置空影响：只要 `completed_at IS NOT NULL` 仍计入 `completedBreakCount` 与达标率分子（详见 §2.4）。

### 4.3 数据库列、接口字段与 TypeScript 字段一一对应表

> 所有实体表列与 TS 接口字段数量、名称（snake_case ↔ camelCase）、含义一一对应；`DailyStats` 为派生结构，无对应数据表。

| 实体 | SQL 列 → TS / API 字段 |
| :--- | :--- |
| `user` ↔ `User` | `id` → `id`；`display_name` → `displayName`；`created_at` → `createdAt`；`updated_at` → `updatedAt` |
| `user_setting` ↔ `UserSetting` | `user_id` → `userId`；`normal_focus_minutes` → `normalFocusMinutes`；`normal_snooze_minutes` → `normalSnoozeMinutes`；`demo_focus_seconds` → `demoFocusSeconds`；`demo_snooze_seconds` → `demoSnoozeSeconds`；`reminder_enabled` → `reminderEnabled`；`sound_enabled` → `soundEnabled`；`updated_at` → `updatedAt` |
| `exercise_item` ↔ `ExerciseItem` | `id` → `id`；`title` → `title`；`category` → `category`；`duration_seconds` → `durationSeconds`；`demo_duration_seconds` → `demoDurationSeconds`；`scene_tip` → `sceneTip`；`steps_json`（JSON 文本） → `steps`（`string[]`）；`benefit` → `benefit`；`is_built_in` → `isBuiltIn` |
| `study_session` ↔ `StudySession` | `id` → `id`；`user_id` → `userId`；`source` → `source`；`status` → `status`；`planned_focus_seconds` → `plannedFocusSeconds`；`elapsed_focus_seconds` → `elapsedFocusSeconds`；`started_at`（可空） → `startedAt: string \| null`；`ended_at`（可空） → `endedAt: string \| null`；`created_at` → `createdAt`；`updated_at` → `updatedAt` |
| `reminder_log` ↔ `ReminderLog` | `id` → `id`；`user_id` → `userId`；`session_id` → `sessionId`；`source` → `source`；`round_no` → `roundNo`；`attempt_no` → `attemptNo`；`action` → `action`；`triggered_at` → `triggeredAt`；`responded_at` → `respondedAt`；`created_at` → `createdAt` |
| `activity_record` ↔ `ActivityRecord` | `id` → `id`；`user_id` → `userId`；`source` → `source`；`session_id`（可空） → `sessionId: string \| null`；`reminder_id`（可空） → `reminderId: string \| null`；`exercise_id` → `exerciseId`；`exercise_title` → `exerciseTitle`；`started_at` → `startedAt`；`completed_at`（可空） → `completedAt: string \| null`；`duration_seconds` → `durationSeconds`；`created_at` → `createdAt`；`updated_at` → `updatedAt` |
| `user_feedback` ↔ `UserFeedback` | `id` → `id`；`user_id`（可空） → `userId: string \| null`；`source` → `source`；`rating`（可空） → `rating: number \| null`；`content` → `content`；`created_at` → `createdAt` |
| 派生 | `DailyStats`：`date`、`focusSeconds`、`focusSessionCount`、`completedBreakCount`、`skippedBreakCount`、`snoozedBreakCount`、`breakCompletionRate` |

---

## 五、示例数据与正常记录的存储隔离及独立重置

### 5.1 本地存储键与数据归属

| 数据类别 | 演示示例数据 key（前缀 `studywell_demo_v1_`） | 正常记录 key（前缀 `studywell_user_v1_`） |
| :--- | :--- | :--- |
| 设置 | `studywell_demo_v1_settings` | `studywell_user_v1_settings` |
| 专注会话 | `studywell_demo_v1_sessions` | `studywell_user_v1_sessions` |
| 提醒日志 | `studywell_demo_v1_reminders` | `studywell_user_v1_reminders` |
| 活动记录 | `studywell_demo_v1_activities` | `studywell_user_v1_activities` |
| 用户反馈 | `studywell_demo_v1_feedbacks` | `studywell_user_v1_feedbacks` |

- 前缀常量 `DEMO_STORAGE_PREFIX = 'studywell_demo_v1_'`、`NORMAL_STORAGE_PREFIX = 'studywell_user_v1_'` 由 `mockData.ts` 导出，读写与重置统一复用，禁止硬编码拼错。
- 演示数据统一使用 `userId = 'demo-user'`、`source = 'demo'`；正常记录统一使用 `userId = 'normal-user'`、`source = 'normal'`（本地模式下用户 ID 仅用于与接口契约对齐）。
- 内置动作库 `DEFAULT_EXERCISES` 为共享只读常量，不属于任一模式的记录，**不随任何重置或清空被删除**。
- 切换模式只切换读取的 key 前缀与 `source` 过滤条件，不得把演示数据迁移或混入正常记录，也不得把正常记录展示到演示模式。

### 5.2 首次初始化与空态保持

- **演示模式首次进入**（对应 key 均不存在时）：
  - 设置写入 `DEFAULT_DEMO_SETTINGS`（`demoFocusSeconds: 10`、`demoSnoozeSeconds: 5`、`normalFocusMinutes: 45`、`normalSnoozeMinutes: 5` 等）；
  - 会话、提醒、活动记录分别写入 `INITIAL_DEMO_SESSIONS`、`INITIAL_DEMO_REMINDERS`、`INITIAL_DEMO_RECORDS`；反馈初始化为 `[]`。
- **正常模式首次进入**：设置使用与 `DEFAULT_DEMO_SETTINGS` 相同的默认数值（`userId` 可按当前模式替换），会话、提醒、活动记录、反馈均初始化为 `[]`，不生成任何示例记录。
- **「未初始化」与「已清空」必须区分**：清空操作会显式写入空数组 `[]`（key 存在）。应用启动时仅在 key **不存在** 时才播种示例数据；key 已存在但值为 `[]` 时必须保持空态，**禁止**因数组为空而自动回填示例数据，否则刷新后空态会丢失，无法验证空数据边界。
- 当演示模式被清空为 `[]` 后，看板应展示空态，且所有 `breakCompletionRate` 为 `null` 显示「暂无数据」；点击「重置示例数据」后才恢复示例数据。

### 5.3 示例数据内容摘要（重置示例数据后的核对基准）

- 共 **10 条**专注会话（`sess_demo_01`~`sess_demo_10`），覆盖近 7 天（含今天；`-6` 天到 `0` 天），其中 9 条 `completed`、1 条 `ended`（计划 30 分钟，实际 10 分钟）。
- 共 **11 条**提醒日志（`rem_demo_01`~`rem_demo_11`）：`accept` 6 条、`skip` 3 条、`snooze` 2 条；其中两条 `snooze` 分别为 4 天前与今天的第 1 次提醒，随后同轮第 2 次提醒（`attemptNo = 2`）为 `accept`。
- 共 **6 条**活动记录（`act_demo_01`~`act_demo_06`），与 6 条 `accept` 提醒一一对应，`reminderId` 互不重复；`completedAt` 均非空。
- 初始示例整体休息达标率 = `6 / (6 + 3) = 66.7%`（延后 2 次不计入分母）；近 7 天每天都有专注记录，首屏趋势图立即呈饱满状态。
- 说明：示例历史记录为让首屏趋势饱满，采用典型学习时长（20~60 分钟）与动作标准时长；在演示模式中**新产生**的记录按加速后的实际计时秒数写入（例如专注 10 秒、微运动 5 秒）。

### 5.4 独立重置与清空机制

| 用户操作 | 仅操作该前缀的 key | 操作结果 | 绝对不影响 |
| :--- | :--- | :--- | :--- |
| 重置示例数据 | `studywell_demo_v1_*` | 演示专用访客恢复 `DEFAULT_DEMO_SETTINGS`；后端常规注册账户仅将演示专属时长恢复为 10 秒 / 5 秒并保留正常时长及共享提醒/提示音开关；`sessions` / `reminders` / `activities` 重写为 `INITIAL_DEMO_*`；`feedbacks` 置为 `[]` | `studywell_user_v1_*` 全部数据；内置动作库；正常模式当前设置、共享提醒/声音偏好与记录 |
| 清空示例数据 | `studywell_demo_v1_*` | 仅将 `sessions` / `reminders` / `activities` / `feedbacks` 写为 `[]`（设置保持当前值）；演示看板立即进入空态并显示「暂无数据」；刷新后仍保持空态 | `studywell_user_v1_*` 全部数据；内置动作库 |
| 清空正常记录 | `studywell_user_v1_*` | 仅将 `sessions` / `reminders` / `activities` / `feedbacks` 写为 `[]`（设置保持当前值）；正常看板进入空态；刷新后保持 | `studywell_demo_v1_*` 全部数据；内置动作库 |
| 恢复默认设置（可选独立按钮） | 当前模式对应的 `*_settings` key | 将该模式设置恢复为默认值（正常设置恢复 45 分钟 / 5 分钟；演示设置恢复 10 秒 / 5 秒） | 该模式已有记录与另一模式全部数据 |

- 判断「重置 / 清空是否只影响目标模式」的方法：在正常模式保留一条记录（或修改一次设置），执行演示模式的「重置示例数据」与「清空示例数据」，切回正常模式记录与设置必须原样存在；反之先记录演示模式状态，再执行「清空正常记录」，切回演示模式示例数据必须原样存在。
- 后端持久化模式使用 §3.9 的 `POST /api/v1/users/{userId}/data/reset`，隔离语义与上表完全一致。
