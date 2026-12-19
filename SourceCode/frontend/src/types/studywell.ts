/**
 * StudyWell（学憩）领域类型定义（v1）
 *
 * 与以下文件保持严格一一对应：
 * - SourceCode/db/schema.sql
 * - docs/spec/data-and-api.md
 *
 * 约定：
 * - 所有时间戳均为 ISO 8601 字符串（含时区偏移，推荐 UTC，如 2026-12-17T12:00:00.000Z）；
 * - 所有 *Seconds 字段单位为秒；normal*Minutes / *Minutes 字段单位为分钟；
 * - AppMode 同时用作记录来源 source：'demo' 为演示示例数据，'normal' 为正常记录；
 * - 统计日 DailyStats.date 按 Asia/Shanghai（UTC+8）自然日切分，格式 YYYY-MM-DD。
 */

export type AppMode = 'demo' | 'normal';

/** 记录来源，与 AppMode 一致；数据库列名为 source */
export type RecordSource = AppMode;

/** 专注会话状态：idle 未开始 / running 专注中 / paused 已暂停 / completed 正常完成 / ended 手动结束 */
export type StudySessionStatus = 'idle' | 'running' | 'paused' | 'completed' | 'ended';

/** 提醒动作：accept 接受并进入微运动 / snooze 延后 / skip 跳过（不记完成） */
export type ReminderAction = 'accept' | 'snooze' | 'skip';

/** 微运动分类编码，中文名称见 EXERCISE_CATEGORY_LABELS */
export type ExerciseCategory = 'cervical' | 'eye' | 'shoulder' | 'wrist' | 'ankle' | 'breathing';

export const APP_MODE_LABELS: Record<AppMode, string> = {
  demo: '演示模式',
  normal: '正常模式',
};

export const SESSION_STATUS_LABELS: Record<StudySessionStatus, string> = {
  idle: '未开始',
  running: '专注中',
  paused: '已暂停',
  completed: '已完成',
  ended: '已结束',
};

export const REMINDER_ACTION_LABELS: Record<ReminderAction, string> = {
  accept: '接受',
  snooze: '延后',
  skip: '跳过',
};

export const EXERCISE_CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  cervical: '颈椎放松',
  eye: '护眼放松',
  shoulder: '肩背拉伸',
  wrist: '手腕舒展',
  ankle: '踝泵踮脚',
  breathing: '呼吸调节',
};

/** 用户角色 */
export type UserRole = 'student' | 'admin';

/** 已认证用户信息（不含密码哈希） */
export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: AuthUser | null;
}

/** 用户表 user */
export interface User {
  id: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

/** 用户设置表 user_setting（与用户一对一） */
export interface UserSetting {
  userId: string;
  /** 正常模式单次专注时长（分钟），默认 45 */
  normalFocusMinutes: number;
  /** 正常模式提醒延后时长（分钟），默认 5 */
  normalSnoozeMinutes: number;
  /** 演示模式单次专注时长（秒），默认 10 */
  demoFocusSeconds: number;
  /** 演示模式提醒延后时长（秒），默认 5 */
  demoSnoozeSeconds: number;
  /** 是否开启休息提醒 */
  reminderEnabled: boolean;
  /** 是否开启提示音 */
  soundEnabled: boolean;
  updatedAt: string;
}

/** 微运动动作表 exercise_item；steps 对应数据库 steps_json（JSON 数组文本） */
export interface ExerciseItem {
  id: string;
  title: string;
  category: ExerciseCategory;
  /** 正常模式下动作建议时长（秒） */
  durationSeconds: number;
  /** 演示模式加速倒计时时长（秒），默认 5 */
  demoDurationSeconds: number;
  /** 场景提示：适配自习室 / 宿舍等安静场景 */
  sceneTip: string;
  steps: string[];
  benefit: string;
  isBuiltIn: boolean;
}

/** 专注会话表 study_session */
export interface StudySession {
  id: string;
  userId: string;
  source: RecordSource;
  status: StudySessionStatus;
  /** 计划专注时长（秒） */
  plannedFocusSeconds: number;
  /** 已累计的有效专注时长（秒），不含暂停时间 */
  elapsedFocusSeconds: number;
  startedAt: string | null;
  endedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** 提醒日志表 reminder_log */
export interface ReminderLog {
  id: string;
  userId: string;
  sessionId: string;
  source: RecordSource;
  /** 第几轮休息提醒，从 1 开始 */
  roundNo: number;
  /** 同一轮内第几次提醒（延后重提醒时 +1），从 1 开始 */
  attemptNo: number;
  action: ReminderAction;
  triggeredAt: string;
  respondedAt: string;
  createdAt: string;
}

/** 活动记录表 activity_record（微运动完成记录） */
export interface ActivityRecord {
  id: string;
  userId: string;
  source: RecordSource;
  sessionId: string | null;
  /** 来源提醒；同一 reminderId 最多一条完成记录（防重复记账） */
  reminderId: string | null;
  exerciseId: string;
  /** 完成时的动作标题快照，避免动作库调整后历史记录显示错乱 */
  exerciseTitle: string;
  startedAt: string;
  completedAt: string | null;
  /** 实际完成计时秒数：演示模式为加速后的实际秒数，正常模式为动作实际秒数 */
  durationSeconds: number;
  createdAt: string;
  updatedAt: string;
}

/** 用户反馈表 user_feedback */
export interface UserFeedback {
  id: string;
  userId: string | null;
  source: RecordSource;
  /** 1~5 星，可不填 */
  rating: number | null;
  content: string;
  createdAt: string;
}

/**
 * 看板每日统计（派生结构，不对应独立数据表）
 * 由专注会话、提醒日志、活动记录实时聚合得出；修改或删除明细后需立即重算。
 */
export interface DailyStats {
  /** Asia/Shanghai（UTC+8）自然日，格式 YYYY-MM-DD */
  date: string;
  /** 当日 status ∈ completed|ended 且 elapsedFocusSeconds > 0 的会话累计专注秒数 */
  focusSeconds: number;
  /** 当日计入统计的专注会话次数 */
  focusSessionCount: number;
  /** 当日完成的微运动次数（activityRecord.completedAt 非空） */
  completedBreakCount: number;
  /** 当日跳过的提醒次数（reminderLog.action = 'skip'），计入达标率分母 */
  skippedBreakCount: number;
  /** 当日延后的提醒次数（reminderLog.action = 'snooze'），不计入达标率分母 */
  snoozedBreakCount: number;
  /**
   * 休息达标率 = completedBreakCount / (completedBreakCount + skippedBreakCount)
   * 范围 0~1（展示时乘以 100 并保留 1 位小数）；
   * 分母为 0 时必须为 null，界面显示“暂无数据”，不得显示 0% 或 100%。
   */
  breakCompletionRate: number | null;
}
