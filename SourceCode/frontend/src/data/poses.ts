import type { ExerciseCategory } from '@/types/studywell'

export type PoseKind = 'neck' | 'eye' | 'shoulder' | 'wrist' | 'ankle' | 'breath'

export interface PoseMeta {
  kind: PoseKind
  /** Short category pill label matching the A-edition card design */
  shortCategoryLabel: string
  /** True for silent seated exercises; only shoulder stretch (includes light arm lift & tapping) is false */
  quiet: boolean
  /** Posture badge shown on card & practice header */
  postureBadge: string
  /** Accessible aria-label describing exact posture & direction */
  label: string
  /** Concise card summary line strictly aligned with built-in repo exercise copy */
  cardCue: string
  /** Practice illustration callout tags (strictly aligned with graphic arrows & repo copy) */
  callouts: {
    top?: string
    left?: string
    right?: string
  }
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

// Strictly aligned with the 6 built-in movements in mockData.ts & backend db.py.
// Shoulder stretch is the sole non-quiet movement (light arm extension / tapping).
export const poses: Record<string, PoseMeta | undefined> = {
  ex_cervical_relax: {
    kind: 'neck',
    shortCategoryLabel: '颈',
    quiet: true,
    postureBadge: '安静坐姿',
    label: '双肩自然下沉，头向一侧轻倾放松颈部',
    cardCue: '下巴轻画弧并左右侧屈，双肩保持下沉',
    callouts: {
      top: '中立基准线',
      left: '对侧肩保持下沉',
      right: '头向一侧轻倾',
    },
  },
  ex_eye_20_20_20: {
    kind: 'eye',
    shortCategoryLabel: '眼',
    quiet: true,
    postureBadge: '安静坐姿',
    label: '视线离开屏幕，远眺约 6 米外远处景物',
    cardCue: '视线离开屏幕，远眺 6 米外景物 20 秒',
    callouts: {
      left: '视线离开屏幕',
      right: '远眺 6 米外景物',
    },
  },
  ex_shoulder_stretch: {
    kind: 'shoulder',
    shortCategoryLabel: '肩',
    quiet: false,
    postureBadge: '轻度展臂',
    label: '双手十指交叉上推，吸气时双臂向上伸展',
    cardCue: '十指交叉上举展肩，舒缓久坐肩背酸胀',
    callouts: {
      top: '双手交叉上推',
      right: '双臂向上延展',
    },
  },
  ex_wrist_flex: {
    kind: 'wrist',
    shortCategoryLabel: '腕',
    quiet: true,
    postureBadge: '安静坐姿',
    label: '手臂水平前伸，掌心向下，另一手轻拉手指向下压拉伸前臂',
    cardCue: '双臂前伸掌心向下，轻拉手指向下压拉伸',
    callouts: {
      left: '前臂水平前伸',
      right: '手腕向下轻压',
    },
  },
  ex_ankle_pump: {
    kind: 'ankle',
    shortCategoryLabel: '踝',
    quiet: true,
    postureBadge: '安静坐姿',
    label: '脚跟着地，脚尖缓慢向上勾起翘起，再交替踮脚',
    cardCue: '桌下脚跟着地，缓慢勾脚尖翘起并交替踮脚',
    callouts: {
      left: '脚跟轻抵地面',
      right: '脚尖向上勾起',
    },
  },
  ex_breathing_444: {
    kind: 'breath',
    shortCategoryLabel: '呼吸',
    quiet: true,
    postureBadge: '安静坐姿',
    label: '坐直放松双肩，按吸气 4 秒、轻屏 4 秒、呼气 4 秒节律呼吸',
    cardCue: '鼻吸 4 秒、轻屏 4 秒、缓呼 4 秒调节状态',
    callouts: {
      left: '双肩自然下沉',
      right: '4-4-4 匀速呼吸',
    },
  },
}

export function isQuietExercise(exercise: { id: string; category: ExerciseCategory }): boolean {
  const known = poses[exercise.id]
  if (known) return known.quiet
  return exercise.category !== 'shoulder'
}

export function getPoseMeta(exercise: { id: string; category: ExerciseCategory }): PoseMeta {
  const known = poses[exercise.id]
  if (known) return known
  const kind = CATEGORY_TO_POSE_KIND[exercise.category] ?? 'neck'
  const fallbackQuiet = exercise.category !== 'shoulder'
  return {
    kind,
    shortCategoryLabel: CATEGORY_SHORT_LABELS[exercise.category] ?? '微动',
    quiet: fallbackQuiet,
    postureBadge: fallbackQuiet ? '安静坐姿' : '轻度展臂',
    label: '按步骤缓慢完成坐姿放松动作',
    cardCue: '按步骤缓慢跟练，放松久坐肌群',
    callouts: {},
  }
}
