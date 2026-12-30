/**
 * StudyWell（学憩）内置动作库与演示示例数据（v1）
 *
 * - DEFAULT_EXERCISES：6 条适合自习室 / 宿舍静默完成、低打扰的微运动动作；
 * - DEFAULT_DEMO_SETTINGS：演示模式 10 秒专注 / 5 秒延后，正常模式 45 分钟专注 / 5 分钟延后；
 * - INITIAL_DEMO_SESSIONS / INITIAL_DEMO_REMINDERS / INITIAL_DEMO_RECORDS：
 *   覆盖近 7 天（含今天）的示例数据，首次进入演示模式即可看到完整趋势；
 * - 示例数据与正常记录通过 localStorage 前缀隔离：
 *   studywell_demo_v1_*（示例） / studywell_user_v1_*（正常），支持独立重置与清空。
 *
 * 说明：示例历史记录为让首屏趋势饱满，采用典型学习时长（20~60 分钟）和动作标准时长；
 * 演示模式中新产生的记录按加速后的实际计时秒数（如 5 秒）写入。
 */

import type {
  ActivityRecord,
  ExerciseItem,
  ReminderLog,
  StudySession,
  UserSetting,
} from '../types/studywell';

export const DEMO_USER_ID = 'demo-user';
export const NORMAL_USER_ID = 'normal-user';

/** localStorage key 前缀：演示示例数据（重置 / 清空示例数据只允许操作该前缀） */
export const DEMO_STORAGE_PREFIX = 'studywell_demo_v1_';
/** localStorage key 前缀：正常记录数据（清空正常记录只允许操作该前缀） */
export const NORMAL_STORAGE_PREFIX = 'studywell_user_v1_';

/** 6 条内置微运动动作（与 schema.sql 的 exercise_item 字段一一对应） */
export const DEFAULT_EXERCISES: ExerciseItem[] = [
  {
    id: 'ex_cervical_relax',
    title: '颈椎放松',
    category: 'cervical',
    durationSeconds: 60,
    demoDurationSeconds: 5,
    sceneTip: '坐在座位上即可完成，动作缓慢，不发出声响。',
    steps: [
      '坐直，双肩自然下沉，眼睛平视前方。',
      '吸气时下巴缓慢向前画弧，感受颈后拉伸，保持 3 秒。',
      '缓慢回到正中，再完成左右侧屈各 1 次。',
      '全程配合缓慢呼吸，重复 2 轮；如出现头晕请立即停止。',
    ],
    benefit: '放松长时间低头造成的颈后与颈侧紧张，缓解颈部僵硬。',
    isBuiltIn: true,
  },
  {
    id: 'ex_eye_20_20_20',
    title: '20-20-20 护眼',
    category: 'eye',
    durationSeconds: 20,
    demoDurationSeconds: 5,
    sceneTip: '无需起身，在座位上抬头即可完成，适合自习室与宿舍。',
    steps: [
      '停下书写或屏幕操作，将视线从书本、屏幕移开。',
      '抬头看向约 6 米（20 英尺）外的远处物体。',
      '保持眨眼与自然呼吸，持续注视 20 秒。',
    ],
    benefit: '帮助调节睫状肌、缓解视疲劳，是常用的 20-20-20 护眼法。',
    isBuiltIn: true,
  },
  {
    id: 'ex_shoulder_stretch',
    title: '坐姿肩背拉伸',
    category: 'shoulder',
    durationSeconds: 60,
    demoDurationSeconds: 5,
    sceneTip: '动作幅度小，坐着即可完成，不会打扰周围同学。',
    steps: [
      '坐直，双手十指交叉，掌心向前上方推起。',
      '吸气时双臂上举，感受肩背向上延展，保持 5 秒。',
      '呼气时缓慢放下，双手轻拍肩胛区放松。',
      '重复 4 次，保持呼吸均匀。',
    ],
    benefit: '激活肩背肌群，缓解久坐低头带来的圆肩与背部酸胀。',
    isBuiltIn: true,
  },
  {
    id: 'ex_wrist_flex',
    title: '手腕舒展',
    category: 'wrist',
    durationSeconds: 30,
    demoDurationSeconds: 5,
    sceneTip: '适合键盘、鼠标操作间隙完成，无声且不占空间。',
    steps: [
      '双臂前伸，掌心向下，另一只手轻拉手指向下保持 5 秒。',
      '翻掌向上，轻拉手指向上保持 5 秒。',
      '缓慢握拳再张开，活动指关节 5 次。',
      '左右手交替进行。',
    ],
    benefit: '放松前臂与腕部肌群，缓解打字、写字带来的手腕紧张。',
    isBuiltIn: true,
  },
  {
    id: 'ex_ankle_pump',
    title: '坐姿踝泵/踮脚',
    category: 'ankle',
    durationSeconds: 40,
    demoDurationSeconds: 5,
    sceneTip: '在座位上即可完成，桌面下活动脚踝，不影响他人。',
    steps: [
      '坐直，双脚平放地面，膝盖与髋部保持约 90°。',
      '缓慢勾脚尖，感受小腿后侧拉伸，保持 3 秒。',
      '再缓慢踮起脚尖，感受小腿前侧发力，保持 3 秒。',
      '交替重复 6 次，促进下肢血液回流。',
    ],
    benefit: '通过小腿肌肉泵促进下肢血液循环，减少久坐带来的下肢沉重感。',
    isBuiltIn: true,
  },
  {
    id: 'ex_breathing_444',
    title: '4-4-4 深呼吸',
    category: 'breathing',
    durationSeconds: 36,
    demoDurationSeconds: 5,
    sceneTip: '闭眼或垂目即可完成，安静无干扰，适合学习间隙调节状态。',
    steps: [
      '坐直，双肩放松，用鼻子缓慢吸气 4 秒。',
      '屏息保持 4 秒，不要憋气过久。',
      '用嘴缓慢呼气 4 秒，感受肩颈下沉。',
      '重复 3 轮，如有不适请恢复自然呼吸。',
    ],
    benefit: '放慢呼吸节奏，帮助从高强度学习状态中短暂恢复专注与平静。',
    isBuiltIn: true,
  },
];

/** 默认设置：同时包含演示模式（秒）与正常模式（分钟）的明确时间单位字段 */
export const DEFAULT_DEMO_SETTINGS: UserSetting = {
  userId: DEMO_USER_ID,
  normalFocusMinutes: 45,
  normalSnoozeMinutes: 5,
  demoFocusSeconds: 10,
  demoSnoozeSeconds: 5,
  reminderEnabled: true,
  soundEnabled: false,
  updatedAt: '2026-12-17T12:00:00.000Z',
};

// ---------------------------------------------------------------------------
// 示例数据时间工具：示例数据基于模块加载时的“今天”生成，保证近 7 天始终有数据
// ---------------------------------------------------------------------------

const NOW = new Date();
const NOW_MS = NOW.getTime();

/** 取本地日期偏移 offsetDays 天后的本地时间，输出 ISO 8601（UTC）字符串 */
function localDateTime(offsetDays: number, hours: number, minutes: number, seconds = 0): string {
  const date = new Date(
    NOW.getFullYear(),
    NOW.getMonth(),
    NOW.getDate() + offsetDays,
    hours,
    minutes,
    seconds,
    0,
  );
  return date.toISOString();
}

/** 当前时刻之前 minutes 分钟的时间，用于今天的示例记录（避免出现未来时间） */
function minutesBeforeNow(minutes: number): string {
  return new Date(NOW_MS - minutes * 60 * 1000).toISOString();
}

function shiftSeconds(iso: string, deltaSeconds: number): string {
  return new Date(new Date(iso).getTime() + deltaSeconds * 1000).toISOString();
}

function exerciseById(exerciseId: string): ExerciseItem {
  const item = DEFAULT_EXERCISES.find((exercise) => exercise.id === exerciseId);
  if (!item) {
    throw new Error(`Unknown exercise in mock data: ${exerciseId}`);
  }
  return item;
}

// ---------------------------------------------------------------------------
// 示例会话：近 7 天共 10 条（9 条 completed + 1 条 ended）
// ---------------------------------------------------------------------------

const END_D6 = localDateTime(-6, 9, 55, 0);
const END_D5 = localDateTime(-5, 15, 0, 0);
const END_D4 = localDateTime(-4, 19, 30, 0);
const END_D3 = localDateTime(-3, 15, 50, 0);
const END_D2 = localDateTime(-2, 20, 40, 0);
const END_D1_S6 = localDateTime(-1, 11, 0, 0);
const END_D1_S7 = localDateTime(-1, 16, 30, 0);
const END_TODAY_S8 = minutesBeforeNow(10);
const END_TODAY_S9 = minutesBeforeNow(3);
const END_TODAY_S10 = minutesBeforeNow(30);

function completedSession(id: string, endAt: string, focusSeconds: number): StudySession {
  const startedAt = shiftSeconds(endAt, -focusSeconds);
  return {
    id,
    userId: DEMO_USER_ID,
    source: 'demo',
    status: 'completed',
    plannedFocusSeconds: focusSeconds,
    elapsedFocusSeconds: focusSeconds,
    startedAt,
    endedAt: endAt,
    createdAt: startedAt,
    updatedAt: endAt,
  };
}

const ENDED_SESSION_START = shiftSeconds(END_TODAY_S10, -600);

export const INITIAL_DEMO_SESSIONS: StudySession[] = [
  // 6 天前：45 分钟
  completedSession('sess_demo_01', END_D6, 2700),
  // 5 天前：60 分钟
  completedSession('sess_demo_02', END_D5, 3600),
  // 4 天前：30 分钟
  completedSession('sess_demo_03', END_D4, 1800),
  // 3 天前：50 分钟
  completedSession('sess_demo_04', END_D3, 3000),
  // 2 天前：40 分钟
  completedSession('sess_demo_05', END_D2, 2400),
  // 昨天：60 分钟
  completedSession('sess_demo_06', END_D1_S6, 3600),
  // 昨天：30 分钟
  completedSession('sess_demo_07', END_D1_S7, 1800),
  // 今天：45 分钟
  completedSession('sess_demo_08', END_TODAY_S8, 2700),
  // 今天：20 分钟
  completedSession('sess_demo_09', END_TODAY_S9, 1200),
  // 今天：计划 30 分钟，学到 10 分钟后手动结束
  {
    id: 'sess_demo_10',
    userId: DEMO_USER_ID,
    source: 'demo',
    status: 'ended',
    plannedFocusSeconds: 1800,
    elapsedFocusSeconds: 600,
    startedAt: ENDED_SESSION_START,
    endedAt: END_TODAY_S10,
    createdAt: ENDED_SESSION_START,
    updatedAt: END_TODAY_S10,
  },
];

// ---------------------------------------------------------------------------
// 示例提醒日志：11 条（accept 6、skip 3、snooze 2）
// ---------------------------------------------------------------------------

function makeReminder(params: {
  id: string;
  sessionId: string;
  roundNo: number;
  attemptNo: number;
  action: ReminderLog['action'];
  triggeredAt: string;
  respondedAt: string;
}): ReminderLog {
  return {
    id: params.id,
    userId: DEMO_USER_ID,
    sessionId: params.sessionId,
    source: 'demo',
    roundNo: params.roundNo,
    attemptNo: params.attemptNo,
    action: params.action,
    triggeredAt: params.triggeredAt,
    respondedAt: params.respondedAt,
    createdAt: params.respondedAt,
  };
}

export const INITIAL_DEMO_REMINDERS: ReminderLog[] = [
  // 6 天前：接受
  makeReminder({
    id: 'rem_demo_01',
    sessionId: 'sess_demo_01',
    roundNo: 1,
    attemptNo: 1,
    action: 'accept',
    triggeredAt: shiftSeconds(END_D6, 10),
    respondedAt: shiftSeconds(END_D6, 15),
  }),
  // 5 天前：跳过（不记完成）
  makeReminder({
    id: 'rem_demo_02',
    sessionId: 'sess_demo_02',
    roundNo: 1,
    attemptNo: 1,
    action: 'skip',
    triggeredAt: shiftSeconds(END_D5, 10),
    respondedAt: shiftSeconds(END_D5, 14),
  }),
  // 4 天前：先延后 5 秒（第 1 次）
  makeReminder({
    id: 'rem_demo_03',
    sessionId: 'sess_demo_03',
    roundNo: 1,
    attemptNo: 1,
    action: 'snooze',
    triggeredAt: shiftSeconds(END_D4, 10),
    respondedAt: shiftSeconds(END_D4, 15),
  }),
  // 4 天前：延后后再次提醒并接受（第 2 次）
  makeReminder({
    id: 'rem_demo_04',
    sessionId: 'sess_demo_03',
    roundNo: 1,
    attemptNo: 2,
    action: 'accept',
    triggeredAt: shiftSeconds(END_D4, 20),
    respondedAt: shiftSeconds(END_D4, 25),
  }),
  // 3 天前：跳过
  makeReminder({
    id: 'rem_demo_05',
    sessionId: 'sess_demo_04',
    roundNo: 1,
    attemptNo: 1,
    action: 'skip',
    triggeredAt: shiftSeconds(END_D3, 10),
    respondedAt: shiftSeconds(END_D3, 14),
  }),
  // 2 天前：接受
  makeReminder({
    id: 'rem_demo_06',
    sessionId: 'sess_demo_05',
    roundNo: 1,
    attemptNo: 1,
    action: 'accept',
    triggeredAt: shiftSeconds(END_D2, 10),
    respondedAt: shiftSeconds(END_D2, 15),
  }),
  // 昨天上午：接受
  makeReminder({
    id: 'rem_demo_07',
    sessionId: 'sess_demo_06',
    roundNo: 1,
    attemptNo: 1,
    action: 'accept',
    triggeredAt: shiftSeconds(END_D1_S6, 10),
    respondedAt: shiftSeconds(END_D1_S6, 15),
  }),
  // 昨天下午：接受
  makeReminder({
    id: 'rem_demo_08',
    sessionId: 'sess_demo_07',
    roundNo: 1,
    attemptNo: 1,
    action: 'accept',
    triggeredAt: shiftSeconds(END_D1_S7, 10),
    respondedAt: shiftSeconds(END_D1_S7, 15),
  }),
  // 今天：先延后 5 秒（第 1 次）
  makeReminder({
    id: 'rem_demo_09',
    sessionId: 'sess_demo_08',
    roundNo: 1,
    attemptNo: 1,
    action: 'snooze',
    triggeredAt: shiftSeconds(END_TODAY_S8, 10),
    respondedAt: shiftSeconds(END_TODAY_S8, 15),
  }),
  // 今天：延后后再次提醒并接受（第 2 次）
  makeReminder({
    id: 'rem_demo_10',
    sessionId: 'sess_demo_08',
    roundNo: 1,
    attemptNo: 2,
    action: 'accept',
    triggeredAt: shiftSeconds(END_TODAY_S8, 20),
    respondedAt: shiftSeconds(END_TODAY_S8, 25),
  }),
  // 今天：跳过
  makeReminder({
    id: 'rem_demo_11',
    sessionId: 'sess_demo_09',
    roundNo: 1,
    attemptNo: 1,
    action: 'skip',
    triggeredAt: shiftSeconds(END_TODAY_S9, 10),
    respondedAt: shiftSeconds(END_TODAY_S9, 14),
  }),
];

// ---------------------------------------------------------------------------
// 示例活动记录：6 条完成记录（与 accept 提醒一一对应，reminderId 唯一）
// 初始示例整体达标率 = 6 / (6 + 3) = 66.7%（延后 2 次不计入分母）
// ---------------------------------------------------------------------------

function makeActivity(params: {
  id: string;
  sessionId: string;
  reminderId: string;
  exerciseId: string;
  startedAt: string;
}): ActivityRecord {
  const exercise = exerciseById(params.exerciseId);
  const completedAt = shiftSeconds(params.startedAt, exercise.durationSeconds);
  return {
    id: params.id,
    userId: DEMO_USER_ID,
    source: 'demo',
    sessionId: params.sessionId,
    reminderId: params.reminderId,
    exerciseId: exercise.id,
    exerciseTitle: exercise.title,
    startedAt: params.startedAt,
    completedAt,
    durationSeconds: exercise.durationSeconds,
    createdAt: completedAt,
    updatedAt: completedAt,
  };
}

export const INITIAL_DEMO_RECORDS: ActivityRecord[] = [
  makeActivity({
    id: 'act_demo_01',
    sessionId: 'sess_demo_01',
    reminderId: 'rem_demo_01',
    exerciseId: 'ex_cervical_relax',
    startedAt: shiftSeconds(END_D6, 15),
  }),
  makeActivity({
    id: 'act_demo_02',
    sessionId: 'sess_demo_03',
    reminderId: 'rem_demo_04',
    exerciseId: 'ex_eye_20_20_20',
    startedAt: shiftSeconds(END_D4, 25),
  }),
  makeActivity({
    id: 'act_demo_03',
    sessionId: 'sess_demo_05',
    reminderId: 'rem_demo_06',
    exerciseId: 'ex_shoulder_stretch',
    startedAt: shiftSeconds(END_D2, 15),
  }),
  makeActivity({
    id: 'act_demo_04',
    sessionId: 'sess_demo_06',
    reminderId: 'rem_demo_07',
    exerciseId: 'ex_wrist_flex',
    startedAt: shiftSeconds(END_D1_S6, 15),
  }),
  makeActivity({
    id: 'act_demo_05',
    sessionId: 'sess_demo_07',
    reminderId: 'rem_demo_08',
    exerciseId: 'ex_ankle_pump',
    startedAt: shiftSeconds(END_D1_S7, 15),
  }),
  makeActivity({
    id: 'act_demo_06',
    sessionId: 'sess_demo_08',
    reminderId: 'rem_demo_10',
    exerciseId: 'ex_breathing_444',
    startedAt: shiftSeconds(END_TODAY_S8, 25),
  }),
];
