-- ============================================================
-- StudyWell（学憩）关系数据库建表脚本（v1）
-- 兼容 MySQL 8.0.16+（默认 InnoDB / utf8mb4），同时可在 SQLite 3 中直接执
-- 行以校验表结构逻辑；脚本只包含建表语句与索引，不包含示例数据。
--
-- 通用约定：
--   1. 主键采用应用侧生成的字符串 ID（VARCHAR(64)），不使用自增列，便于前
--      端本地存储、接口层与数据库共用同一套 ID。
--   2. 时间字段为 DATETIME，约定统一存 UTC；接口层以 ISO 8601 字符串传输。
--   3. 所有 *_seconds 字段单位为秒；normal_*_minutes 字段单位为分钟。
--   4. 枚举值以 CHECK 约束表达，与 TypeScript 类型及接口契约保持一致：
--      - source: demo | normal
--      - study_session.status: idle | running | paused | completed | ended
--      - reminder_log.action: accept | snooze | skip
--      - exercise_item.category: cervical | eye | shoulder | wrist | ankle | breathing
--   5. 防重复记账唯一约束：
--      - reminder_log: UNIQUE (session_id, round_no, attempt_no)
--      - activity_record: UNIQUE (reminder_id)（同一提醒最多生成一条完成记录；
--        数据库对 NULL 不去重，预留无提醒来源的活动记录）
--   6. 删除级联语义（与 docs/spec/data-and-api.md §2.4 一致）：
--      - reminder_log.session_id -> study_session(id) ON DELETE CASCADE：
--        删除专注会话时，其提醒日志一并删除；
--      - activity_record.session_id -> study_session(id) ON DELETE SET NULL；
--      - activity_record.reminder_id -> reminder_log(id) ON DELETE SET NULL：
--        删除专注会话（或单条提醒）时保留活动记录，并将受影响活动记录的
--        session_id 与 reminder_id 同步置为 NULL，杜绝指向已删会话/提醒的
--        悬空引用；
--      - activity_record.session_id 与 reminder_id 均允许 NULL；UNIQUE
--        (reminder_id) 在 MySQL 8 与 SQLite 中均允许多个 NULL 并存，置空不会
--        引发唯一键冲突。
-- ============================================================

-- 1. 用户表
CREATE TABLE IF NOT EXISTS `user` (
  `id` VARCHAR(64) NOT NULL,
  `display_name` VARCHAR(64) NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
);

-- 2. 用户设置表（与 user 一对一）
CREATE TABLE IF NOT EXISTS `user_setting` (
  `user_id` VARCHAR(64) NOT NULL,
  `normal_focus_minutes` INT NOT NULL DEFAULT 45
    CHECK (`normal_focus_minutes` BETWEEN 1 AND 180),
  `normal_snooze_minutes` INT NOT NULL DEFAULT 5
    CHECK (`normal_snooze_minutes` BETWEEN 1 AND 60),
  `demo_focus_seconds` INT NOT NULL DEFAULT 10
    CHECK (`demo_focus_seconds` BETWEEN 1 AND 600),
  `demo_snooze_seconds` INT NOT NULL DEFAULT 5
    CHECK (`demo_snooze_seconds` BETWEEN 1 AND 300),
  `reminder_enabled` BOOLEAN NOT NULL DEFAULT TRUE,
  `sound_enabled` BOOLEAN NOT NULL DEFAULT FALSE,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`user_id`),
  CONSTRAINT `fk_setting_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE
);

-- 3. 微运动动作库（v1 内置 6 条，与 mockData.DEFAULT_EXERCISES 一一对应）
CREATE TABLE IF NOT EXISTS `exercise_item` (
  `id` VARCHAR(64) NOT NULL,
  `title` VARCHAR(80) NOT NULL,
  `category` VARCHAR(32) NOT NULL
    CHECK (`category` IN ('cervical', 'eye', 'shoulder', 'wrist', 'ankle', 'breathing')),
  `duration_seconds` INT NOT NULL
    CHECK (`duration_seconds` > 0),
  `demo_duration_seconds` INT NOT NULL DEFAULT 5
    CHECK (`demo_duration_seconds` > 0),
  `scene_tip` VARCHAR(255) NOT NULL,
  `steps_json` TEXT NOT NULL,
  `benefit` VARCHAR(255) NOT NULL,
  `is_built_in` BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (`id`)
);

-- 4. 专注会话表
CREATE TABLE IF NOT EXISTS `study_session` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `source` VARCHAR(16) NOT NULL
    CHECK (`source` IN ('demo', 'normal')),
  `status` VARCHAR(16) NOT NULL DEFAULT 'idle'
    CHECK (`status` IN ('idle', 'running', 'paused', 'completed', 'ended')),
  `planned_focus_seconds` INT NOT NULL
    CHECK (`planned_focus_seconds` > 0),
  `elapsed_focus_seconds` INT NOT NULL DEFAULT 0
    CHECK (`elapsed_focus_seconds` >= 0),
  `started_at` DATETIME NULL,
  `ended_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_session_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE
);

-- 5. 提醒日志表
-- round_no 表示第几轮休息提醒；同一轮延后重提醒时 attempt_no 递增。
-- 删除语义：session_id 外键为 ON DELETE CASCADE，删除专注会话时级联清理其提醒日志。
CREATE TABLE IF NOT EXISTS `reminder_log` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `session_id` VARCHAR(64) NOT NULL,
  `source` VARCHAR(16) NOT NULL
    CHECK (`source` IN ('demo', 'normal')),
  `round_no` INT NOT NULL
    CHECK (`round_no` >= 1),
  `attempt_no` INT NOT NULL DEFAULT 1
    CHECK (`attempt_no` >= 1),
  `action` VARCHAR(16) NOT NULL
    CHECK (`action` IN ('accept', 'snooze', 'skip')),
  `triggered_at` DATETIME NOT NULL,
  `responded_at` DATETIME NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `uk_reminder_session_round_attempt`
    UNIQUE (`session_id`, `round_no`, `attempt_no`),
  CONSTRAINT `fk_reminder_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_reminder_session`
    FOREIGN KEY (`session_id`) REFERENCES `study_session` (`id`) ON DELETE CASCADE
);

-- 6. 活动记录表（微运动完成记录；由提醒「接受」后完成产生）
-- uk_activity_reminder 保证同一条提醒最多生成一条完成记录，防止连点重复记账。
-- 删除语义：session_id 与 reminder_id 两个外键均为 ON DELETE SET NULL（两列均可空）。
-- 删除专注会话或提醒日志时保留活动记录及其统计，并将关联的 session_id、reminder_id 同步置为 NULL。
CREATE TABLE IF NOT EXISTS `activity_record` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NOT NULL,
  `source` VARCHAR(16) NOT NULL
    CHECK (`source` IN ('demo', 'normal')),
  `session_id` VARCHAR(64) NULL,
  `reminder_id` VARCHAR(64) NULL,
  `exercise_id` VARCHAR(64) NOT NULL,
  `exercise_title` VARCHAR(80) NOT NULL,
  `started_at` DATETIME NOT NULL,
  `completed_at` DATETIME NULL,
  `duration_seconds` INT NOT NULL
    CHECK (`duration_seconds` >= 0),
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `uk_activity_reminder`
    UNIQUE (`reminder_id`),
  CONSTRAINT `fk_activity_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_activity_session`
    FOREIGN KEY (`session_id`) REFERENCES `study_session` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_activity_reminder`
    FOREIGN KEY (`reminder_id`) REFERENCES `reminder_log` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_activity_exercise`
    FOREIGN KEY (`exercise_id`) REFERENCES `exercise_item` (`id`) ON DELETE RESTRICT
);

-- 7. 用户反馈表
CREATE TABLE IF NOT EXISTS `user_feedback` (
  `id` VARCHAR(64) NOT NULL,
  `user_id` VARCHAR(64) NULL,
  `source` VARCHAR(16) NOT NULL
    CHECK (`source` IN ('demo', 'normal')),
  `rating` INT NULL
    CHECK (`rating` IS NULL OR `rating` BETWEEN 1 AND 5),
  `content` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_feedback_user`
    FOREIGN KEY (`user_id`) REFERENCES `user` (`id`) ON DELETE SET NULL
);

-- 常用查询索引
CREATE INDEX `idx_exercise_category`
  ON `exercise_item` (`category`);

CREATE INDEX `idx_session_user_source_ended`
  ON `study_session` (`user_id`, `source`, `ended_at`);

CREATE INDEX `idx_session_user_status`
  ON `study_session` (`user_id`, `status`);

CREATE INDEX `idx_reminder_user_source_triggered`
  ON `reminder_log` (`user_id`, `source`, `triggered_at`);

CREATE INDEX `idx_reminder_session`
  ON `reminder_log` (`session_id`);

CREATE INDEX `idx_activity_user_source_completed`
  ON `activity_record` (`user_id`, `source`, `completed_at`);

CREATE INDEX `idx_activity_user_exercise`
  ON `activity_record` (`user_id`, `exercise_id`);

CREATE INDEX `idx_activity_session`
  ON `activity_record` (`session_id`);

CREATE INDEX `idx_activity_exercise`
  ON `activity_record` (`exercise_id`);

CREATE INDEX `idx_feedback_user_source_created`
  ON `user_feedback` (`user_id`, `source`, `created_at`);
