import type { ExerciseCategory } from '@/types/studywell'

export type PoseKind = 'neck' | 'eye' | 'shoulder' | 'wrist' | 'ankle' | 'breath'

export interface PoseCallouts {
  top?: string
  left?: string
  right?: string
}

export interface StepPoseMeta {
  /** Accessible aria-label describing exact posture & direction for this step */
  ariaLabel: string
  /** Direction-only concise cue used as left callout in both normal & demo modes */
  directionCue: string
  /** Normal-mode callout tags (right tag uses actual stepSec or direction cue, never stale whole-set seconds) */
  normalCallouts: (stepSec?: number) => PoseCallouts
  /** Demo-mode callout tags (strictly direction cue + demo preview seconds) */
  demoCallouts: (stepSec?: number) => PoseCallouts
}

export interface PoseMeta {
  kind: PoseKind
  /** Short category pill label matching the A-edition card design */
  shortCategoryLabel: string
  /** True for silent seated exercises; only shoulder stretch (includes light arm lift & tapping) is false */
  quiet: boolean
  /** Posture badge shown on card & practice header */
  postureBadge: string
  /** Representative step index displayed on the 6-card selection grid */
  cardStepIndex: number
  /** Accessible aria-label describing the representative movement */
  label: string
  /** Concise card summary line strictly aligned with built-in repo exercise copy */
  cardCue: string
  /** Default practice illustration callout tags (fallback) */
  callouts: PoseCallouts
  /** Per-step synchronized illustration metadata (100% aligned with each step's text & real mode duration) */
  stepMeta: StepPoseMeta[]
}

export const CATEGORY_TO_POSE_KIND: Record<ExerciseCategory, PoseKind> = {
  cervical: 'neck',
  eye: 'eye',
  shoulder: 'shoulder',
  wrist: 'wrist',
  ankle: 'ankle',
  breathing: 'breath',
}

export const CATEGORY_SHORT_LABELS: Record<ExerciseCategory, string> = {
  cervical: '颈',
  eye: '眼',
  shoulder: '肩',
  wrist: '腕',
  ankle: '踝',
  breathing: '呼吸',
}

function makeStepMeta(
  ariaLabel: string,
  top: string,
  normalLeft: string,
  normalRightFn: (stepSec?: number) => string,
  demoLeft?: string
): StepPoseMeta {
  const dirCue = demoLeft ?? normalLeft
  return {
    ariaLabel,
    directionCue: dirCue,
    normalCallouts: (stepSec) => ({
      top,
      left: normalLeft,
      right: normalRightFn(stepSec),
    }),
    demoCallouts: (stepSec) => ({
      top,
      left: dirCue,
      right: stepSec !== undefined ? `演示预览 ${stepSec} 秒` : '演示缩时预览',
    }),
  }
}

// Strictly aligned with the 6 built-in movements in 561af80 mockData.ts & backend db.py.
// Shoulder stretch is the sole non-quiet movement (light arm extension / tapping).
export const poses: Record<string, PoseMeta | undefined> = {
  ex_cervical_relax: {
    kind: 'neck',
    shortCategoryLabel: '颈',
    quiet: true,
    postureBadge: '安静坐姿',
    cardStepIndex: 2,
    label: '双肩自然下沉，头向一侧轻倾放松颈部',
    cardCue: '下巴轻画弧并左右侧屈，双肩保持下沉',
    callouts: {
      top: '中立基准线',
      left: '对侧肩保持下沉',
      right: '头向一侧轻倾',
    },
    stepMeta: [
      makeStepMeta(
        '头部完全端正平视前方，双肩自然下沉',
        '中立基准线',
        '双肩自然下沉',
        () => '头部端正平视',
        '平视端正 · 双肩下沉'
      ),
      makeStepMeta(
        '下巴轻收微低头，感受颈后拉伸',
        '颈后拉伸',
        '轻收下巴低头',
        () => '拉伸颈后',
        '轻收下巴拉伸颈后'
      ),
      makeStepMeta(
        '头向一侧轻倾，对侧肩保持下沉',
        '中立基准线',
        '对侧肩保持下沉',
        () => '头向一侧轻倾',
        '头向一侧轻倾'
      ),
      makeStepMeta(
        '头部缓慢回正，左右轻柔交替重复',
        '中立基准线',
        '缓慢回正',
        () => '轻柔交替重复',
        '缓慢回正交替'
      ),
    ],
  },
  ex_eye_20_20_20: {
    kind: 'eye',
    shortCategoryLabel: '眼',
    quiet: true,
    postureBadge: '安静坐姿',
    cardStepIndex: 1,
    label: '视线离开屏幕，远眺约 6 米外远处景物',
    cardCue: '视线离开屏幕，抬头远眺约 6 米外景物',
    callouts: {
      top: '远眺约 6 米',
      left: '远眺约 6 米外',
      right: '放松睫状肌',
    },
    stepMeta: [
      makeStepMeta(
        '眼睛视线从近处屏幕向侧上方移开，放松睫状肌',
        '视线离屏',
        '移开屏幕视线',
        (s) => (s ? `本步保持 ${s} 秒` : '放松睫状肌'),
        '移开屏幕视线'
      ),
      makeStepMeta(
        '眼睛水平远眺约 6 米外远景绿植',
        '远眺基准线',
        '远眺约 6 米外',
        (s) => (s ? `本步保持 ${s} 秒` : '放松睫状肌'),
        '远眺约 6 米外'
      ),
      makeStepMeta(
        '眼睑轻柔开合自然眨眼，缓解眼干涩',
        '舒缓眨眼',
        '自然眨眼远眺',
        (s) => (s ? `本步保持 ${s} 秒` : '缓解眼干涩'),
        '自然眨眼舒缓'
      ),
    ],
  },
  ex_shoulder_stretch: {
    kind: 'shoulder',
    shortCategoryLabel: '肩',
    quiet: false,
    postureBadge: '轻度展臂',
    cardStepIndex: 1,
    label: '双手十指交叉上推，吸气时双臂向上伸展',
    cardCue: '十指交叉上举展肩，舒缓久坐肩背酸胀',
    callouts: {
      top: '双手交叉上推',
      left: '吸气向上推举',
      right: '打开肩背',
    },
    stepMeta: [
      makeStepMeta(
        '胸前双手十指交叉，端坐准备',
        '坐姿预备',
        '双手十指交叉',
        () => '端坐准备',
        '双手十指交叉'
      ),
      makeStepMeta(
        '吸气双臂向上推举伸展，打开肩背',
        '向上延展',
        '吸气向上推举',
        () => '打开肩背',
        '吸气向上推举'
      ),
      makeStepMeta(
        '呼气双臂缓缓回落，双肩下沉自然放松',
        '缓落放松',
        '呼气双肩下沉',
        () => '自然放松',
        '呼气双肩下沉'
      ),
      makeStepMeta(
        '配合呼吸上下柔和往复缓慢重复',
        '均匀往复',
        '配合呼吸',
        () => '缓慢重复',
        '配合呼吸重复'
      ),
    ],
  },
  ex_wrist_flex: {
    kind: 'wrist',
    shortCategoryLabel: '腕',
    quiet: true,
    postureBadge: '安静坐姿',
    cardStepIndex: 0,
    label: '手臂水平前伸，掌心向下，另一手轻拉手指向下压拉伸前臂',
    cardCue: '双臂前伸掌心向下，轻拉手指向下压拉伸',
    callouts: {
      top: '水平前伸基准',
      left: '掌心向下',
      right: '轻拉手指向下压',
    },
    stepMeta: [
      makeStepMeta(
        '前臂水平伸直掌心向下，另一手轻拉手指向下压拉伸',
        '水平前伸',
        '掌心向下',
        () => '轻拉手指向下压',
        '掌心向下轻压'
      ),
      makeStepMeta(
        '翻掌掌心朝前，另一手轻拉手指向上拉伸',
        '翻掌伸展',
        '翻掌朝前',
        () => '轻拉手指向上',
        '翻掌向上轻拉'
      ),
      makeStepMeta(
        '轻握拳后将五指缓慢舒展张开，活动指关节',
        '指关节放松',
        '轻握拳',
        () => '五指缓慢张开',
        '轻握拳再张开'
      ),
      makeStepMeta(
        '左右手对称换手交替舒展，力度温和',
        '左右交替',
        '换手交替',
        () => '力度温和',
        '左右手交替'
      ),
    ],
  },
  ex_ankle_pump: {
    kind: 'ankle',
    shortCategoryLabel: '踝',
    quiet: true,
    postureBadge: '安静坐姿',
    cardStepIndex: 1,
    label: '脚跟着地，脚尖缓慢向上勾起翘起，再交替踮脚',
    cardCue: '桌下脚跟着地，缓慢勾脚尖翘起并交替踮脚',
    callouts: {
      top: '地面基准线',
      left: '脚跟着地',
      right: '脚尖用力向上勾起',
    },
    stepMeta: [
      makeStepMeta(
        '坐姿端正，双脚平贴地面虚线基准',
        '地面基准线',
        '双脚平放',
        () => '坐姿端正',
        '双脚平放地面'
      ),
      makeStepMeta(
        '脚跟着地，脚尖用力向上勾起翘起',
        '地面基准线',
        '脚跟着地',
        () => '脚尖用力向上勾起',
        '脚跟着地勾脚尖'
      ),
      makeStepMeta(
        '前脚掌着地，脚跟缓慢向上抬起踮脚',
        '地面基准线',
        '前掌着地',
        () => '缓慢抬跟踮脚',
        '前掌着地抬跟踮脚'
      ),
      makeStepMeta(
        '勾脚与踮脚双向柔和交替',
        '地面基准线',
        '勾脚与踮脚',
        (s) => (s ? `本步交替 ${s} 秒` : '缓慢交替'),
        '勾脚踮脚交替'
      ),
    ],
  },
  ex_breathing_444: {
    kind: 'breath',
    shortCategoryLabel: '呼吸',
    quiet: true,
    postureBadge: '安静坐姿',
    cardStepIndex: 2,
    label: '吸气 4 秒 · 屏息 4 秒 · 呼气 4 秒',
    cardCue: '鼻子缓慢吸气 4 秒、屏息保持 4 秒、缓慢呼气 4 秒',
    callouts: {
      top: '4-4-4 深呼吸',
      left: '用嘴缓慢呼气',
      right: '感受肩颈下沉',
    },
    stepMeta: [
      makeStepMeta(
        '坐直放松双肩，用鼻子缓慢吸气',
        '4-4-4 深呼吸',
        '鼻子缓慢吸气',
        (s) => (s ? `本步 ${s} 秒` : '缓慢均匀吸气'),
        '鼻子缓慢吸气'
      ),
      makeStepMeta(
        '屏息平稳保持，不要憋气过久',
        '4-4-4 深呼吸',
        '屏息平稳保持',
        (s) => (s ? `本步 ${s} 秒` : '勿憋气过久'),
        '屏息保持 · 勿憋气过久'
      ),
      makeStepMeta(
        '用嘴缓慢呼气，感受肩颈下沉',
        '4-4-4 深呼吸',
        '用嘴缓慢呼气',
        (s) => (s ? `本步 ${s} 秒` : '感受肩颈下沉'),
        '用嘴缓慢呼气'
      ),
      makeStepMeta(
        '重复练习 4-4-4 深呼吸，如有不适即恢复自然呼吸',
        '4-4-4 深呼吸',
        '续做余下 2 轮',
        (s) => (s ? `本步 ${s} 秒` : '不适即恢复自然呼吸'),
        '继续重复练习'
      ),
    ],
  },
}

export function isQuietExercise(exercise: { id: string; category: ExerciseCategory }): boolean {
  const known =
    poses[exercise.id] ?? (exercise.id === 'ex_eye_relax' ? poses.ex_eye_20_20_20 : undefined)
  if (known) return known.quiet
  return exercise.category !== 'shoulder'
}

export function getPoseMeta(exercise: { id: string; category: ExerciseCategory }): PoseMeta {
  const known =
    poses[exercise.id] ?? (exercise.id === 'ex_eye_relax' ? poses.ex_eye_20_20_20 : undefined)
  if (known) return known
  const kind = CATEGORY_TO_POSE_KIND[exercise.category] ?? 'neck'
  const fallbackQuiet = exercise.category !== 'shoulder'
  return {
    kind,
    shortCategoryLabel: CATEGORY_SHORT_LABELS[exercise.category] ?? '微动',
    quiet: fallbackQuiet,
    postureBadge: fallbackQuiet ? '安静坐姿' : '轻度展臂',
    cardStepIndex: 0,
    label: '按步骤缓慢完成坐姿放松动作',
    cardCue: '按步骤缓慢跟练，放松久坐肌群',
    callouts: {},
    stepMeta: [],
  }
}

export function resolveStepPoseInfo(
  poseMeta: PoseMeta | undefined,
  stepIndex: number,
  options: { stepDurationSeconds?: number; isDemoMode?: boolean } = {}
): { ariaLabel: string; callouts: PoseCallouts } {
  if (!poseMeta || poseMeta.stepMeta.length === 0) {
    return {
      ariaLabel: poseMeta?.label ?? '微运动动作方向图示',
      callouts: poseMeta?.callouts ?? {},
    }
  }
  const clamped = Math.min(poseMeta.stepMeta.length - 1, Math.max(0, stepIndex))
  const step = poseMeta.stepMeta[clamped]
  if (!step) {
    return {
      ariaLabel: poseMeta.label,
      callouts: poseMeta.callouts,
    }
  }
  return {
    ariaLabel: step.ariaLabel,
    callouts: options.isDemoMode
      ? step.demoCallouts(options.stepDurationSeconds)
      : step.normalCallouts(options.stepDurationSeconds),
  }
}
