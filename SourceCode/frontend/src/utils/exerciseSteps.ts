import type { ExerciseItem } from '@/types/studywell'

export interface AllocatedExerciseStep {
  index: number
  shortTitle: string
  /** Original raw step text from exercise definition */
  rawText: string
  /** Mode-aware step instruction text strictly consistent with durationSeconds and standardTotalSeconds */
  text: string
  durationSeconds: number
  startSecond: number
  endSecond: number
}

interface BuiltInStepMeta {
  shortTitles: string[]
  /** Normal-mode weights (exact normal durations when totalSeconds matches their sum) */
  weights: number[]
  /** Normal-mode cue builders (always distinguish standardTotalSec vs stepSec with zero conflict) */
  normalCues: ((stepSec: number, standardTotalSec: number) => string)[]
  /** Demo-mode concise preview cue builders (strictly aligned with demo stepSec, zero stale normal seconds) */
  demoCues: ((stepSec: number) => string)[]
}

/**
 * Step metadata strictly aligned with the 6 built-in exercises in 561af80
 * SourceCode/frontend/src/data/mockData.ts and SourceCode/backend/app/db.py.
 * Guarantees 0 numeric/duration conflicts across all 6 exercises x 23 steps x Normal/Demo (46 states).
 */
const BUILT_IN_STEP_META: Record<string, BuiltInStepMeta> = {
  ex_cervical_relax: {
    shortTitles: ['端坐沉肩', '颈后拉伸', '左右侧屈', '缓息重复'],
    weights: [10, 15, 20, 15],
    normalCues: [
      (s) => `坐直，双肩自然下沉，眼睛平视前方（本步计时 ${s} 秒）。`,
      (s, tot) => `吸气时下巴缓慢向前画弧，感受颈后轻柔拉伸（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
      (s) => `缓慢回到正中，再完成左右侧屈各 1 次（本步计时 ${s} 秒）。`,
      (s, tot) => `全程配合缓慢呼吸柔和重复（整组标准 ${tot} 秒，本步计时 ${s} 秒）；如出现头晕请立即停止。`,
    ],
    demoCues: [
      (s) => `演示预览（本步 ${s} 秒）：坐直，双肩自然下沉，眼睛平视前方。`,
      (s) => `演示预览（本步 ${s} 秒）：吸气时下巴轻收微低头，感受颈后拉伸。`,
      (s) => `演示预览（本步 ${s} 秒）：缓慢回到正中，再完成左右侧屈。`,
      (s) => `演示预览（本步 ${s} 秒）：配合缓慢呼吸柔和回正重复，头晕即停。`,
    ],
  },
  ex_eye_20_20_20: {
    shortTitles: ['移开视线', '远眺6米', '眨眼注视'],
    weights: [3, 5, 12],
    normalCues: [
      (s) => `停下书写或屏幕操作，将视线从书本、屏幕移开（本步计时 ${s} 秒）。`,
      (s, tot) => `抬头看向约 6 米（20 英尺）外的远处物体（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
      (s, tot) => `保持自然眨眼与放松呼吸，持续远眺注视（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
    ],
    demoCues: [
      (s) => `演示预览（本步 ${s} 秒）：停下书写或屏幕操作，将视线移离屏幕。`,
      (s) => `演示预览（本步 ${s} 秒）：抬头看向约 6 米外的远处景物。`,
      (s) => `演示预览（本步 ${s} 秒）：保持自然眨眼与放松呼吸，缓解眼干涩。`,
    ],
  },
  ex_shoulder_stretch: {
    shortTitles: ['十指交叉', '吸气上举', '呼气放松', '均匀重复'],
    weights: [10, 15, 15, 20],
    normalCues: [
      (s) => `坐直，双手十指交叉，掌心向前上方推起（本步计时 ${s} 秒）。`,
      (s, tot) => `吸气时双臂上举，感受肩背向上延展（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
      (s) => `呼气时缓慢放下，双手轻拍肩胛区放松（本步计时 ${s} 秒）。`,
      (s, tot) => `配合均匀呼吸柔和重复展肩与放松（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
    ],
    demoCues: [
      (s) => `演示预览（本步 ${s} 秒）：坐直，胸前双手十指交叉准备。`,
      (s) => `演示预览（本步 ${s} 秒）：吸气时双臂上举，感受肩背向上延展。`,
      (s) => `演示预览（本步 ${s} 秒）：呼气时双臂缓落，双肩下沉自然放松。`,
      (s) => `演示预览（本步 ${s} 秒）：配合均匀呼吸柔和重复展肩。`,
    ],
  },
  ex_wrist_flex: {
    shortTitles: ['掌心下压', '翻掌上拉', '握拳张开', '左右交替'],
    weights: [8, 8, 7, 7],
    normalCues: [
      (s) => `双臂前伸，掌心向下，另一只手轻拉手指向下压拉伸（本步计时 ${s} 秒）。`,
      (s) => `翻掌向上，另一只手轻拉手指向上拉伸前臂（本步计时 ${s} 秒）。`,
      (s) => `缓慢握拳再五指张开，轻柔活动指关节（本步计时 ${s} 秒）。`,
      (s, tot) => `左右手交替轻柔舒展，缓解手腕紧张（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
    ],
    demoCues: [
      (s) => `演示预览（本步 ${s} 秒）：双臂前伸掌心向下，另一手轻拉手指向下压。`,
      (s) => `演示预览（本步 ${s} 秒）：翻掌朝前，另一手轻拉手指向上拉伸。`,
      (s) => `演示预览（本步 ${s} 秒）：轻握拳再将五指缓慢舒展张开。`,
      (s) => `演示预览（本步 ${s} 秒）：左右手轻柔交替舒展前臂与手腕。`,
    ],
  },
  ex_ankle_pump: {
    shortTitles: ['坐直平放', '勾起脚尖', '踮起脚尖', '交替重复'],
    weights: [6, 10, 10, 14],
    normalCues: [
      (s) => `坐直，双脚平放地面，膝盖与髋部保持约 90°（本步计时 ${s} 秒）。`,
      (s) => `脚跟着地，缓慢勾起脚尖感受小腿后侧拉伸（本步计时 ${s} 秒）。`,
      (s) => `前脚掌着地，缓慢踮起脚尖感受小腿前侧发力（本步计时 ${s} 秒）。`,
      (s, tot) => `勾脚与踮脚缓慢交替，促进下肢血液回流（整组标准 ${tot} 秒，本步计时 ${s} 秒）。`,
    ],
    demoCues: [
      (s) => `演示预览（本步 ${s} 秒）：坐直，双脚平放地面，膝盖约 90°。`,
      (s) => `演示预览（本步 ${s} 秒）：脚跟着地，脚尖缓慢向上勾起。`,
      (s) => `演示预览（本步 ${s} 秒）：前脚掌着地，缓慢抬起脚跟踮脚。`,
      (s) => `演示预览（本步 ${s} 秒）：勾脚与踮脚缓慢交替活动脚踝。`,
    ],
  },
  ex_breathing_444: {
    shortTitles: ['缓慢吸气', '屏息保持', '缓慢呼气', '重复练习'],
    weights: [4, 4, 4, 24],
    normalCues: [
      (s) => `坐直，双肩放松，用鼻子缓慢吸气（本步计时 ${s} 秒）。`,
      (s) => `屏息保持，不要憋气过久（本步计时 ${s} 秒）。`,
      (s) => `用嘴缓慢呼气，感受肩颈下沉（本步计时 ${s} 秒）。`,
      (s, tot) => `续做余下 2 轮（整组标准 ${tot} 秒共 3 轮，本步计时 ${s} 秒）；如有不适请恢复自然呼吸。`,
    ],
    demoCues: [
      (s) => `演示预览（本步 ${s} 秒）：坐直，双肩放松，用鼻子缓慢吸气。`,
      (s) => `演示预览（本步 ${s} 秒）：屏息平稳保持，不要憋气过久。`,
      (s) => `演示预览（本步 ${s} 秒）：用嘴缓慢呼气，感受肩颈下沉。`,
      (s) => `演示预览（本步 ${s} 秒）：按 4-4-4 节律重复练习，如有不适请恢复自然呼吸。`,
    ],
  },
}

function fallbackShortTitle(stepText: string, index: number): string {
  const cleaned = stepText.replace(/[，。；、：！？\s]+/g, '').trim()
  if (!cleaned) return `步骤${index + 1}`
  return cleaned.length <= 5 ? cleaned : cleaned.slice(0, 4)
}

/**
 * Allocate integer seconds across N steps such that:
 *   sum(result) === safeTotal
 * When safeTotal >= N, every step receives at least 1 second.
 */
export function apportionStepDurations(totalSeconds: number, weights: number[]): number[] {
  const n = weights.length
  if (n === 0) return []
  const safeTotal = Math.max(0, Math.round(totalSeconds))
  if (safeTotal === 0) return Array(n).fill(0)

  const positiveWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 1))
  const weightSum = positiveWeights.reduce((acc, w) => acc + w, 0)

  if (
    Math.round(weightSum) === safeTotal &&
    positiveWeights.every((w) => Number.isInteger(w) && w >= 1)
  ) {
    return [...positiveWeights]
  }

  if (safeTotal < n) {
    const ranked = positiveWeights
      .map((w, idx) => ({ w, idx }))
      .sort((a, b) => b.w - a.w || a.idx - b.idx)
    const out = Array<number>(n).fill(0)
    for (let i = 0; i < safeTotal; i++) {
      out[ranked[i].idx] = 1
    }
    return out
  }

  const base = Array<number>(n).fill(1)
  const remaining = safeTotal - n
  if (remaining === 0) return base

  const rawExtras = positiveWeights.map((w) => (remaining * w) / weightSum)
  const floored = rawExtras.map((v) => Math.floor(v))
  const leftover = remaining - floored.reduce((acc, v) => acc + v, 0)

  const order = rawExtras
    .map((v, idx) => ({ frac: v - floored[idx], weight: positiveWeights[idx], idx }))
    .sort((a, b) => b.frac - a.frac || b.weight - a.weight || a.idx - b.idx)

  for (let i = 0; i < leftover; i++) {
    floored[order[i % n].idx] += 1
  }

  return base.map((b, idx) => b + floored[idx])
}

/**
 * Build ordered step schedule with real per-step durations summing strictly to totalSeconds
 * and mode-aware step cues that never conflict with the active step timer.
 */
export function buildAllocatedExerciseSteps(
  exercise: Pick<ExerciseItem, 'id' | 'steps' | 'durationSeconds'>,
  totalSeconds: number,
  isDemoMode = false
): AllocatedExerciseStep[] {
  const steps = exercise.steps.length > 0 ? exercise.steps : ['按提示缓慢完成本次放松动作。']
  const meta = BUILT_IN_STEP_META[exercise.id]
  const weights =
    meta && meta.weights.length === steps.length ? meta.weights : Array<number>(steps.length).fill(1)
  const standardTotalSec = exercise.durationSeconds || totalSeconds

  const durations = apportionStepDurations(totalSeconds, weights)
  let cursor = 0
  return steps.map((rawText, index) => {
    const dur = durations[index] ?? 0
    const startSecond = cursor
    const endSecond = cursor + dur
    cursor = endSecond
    const shortTitle =
      meta && meta.shortTitles[index] ? meta.shortTitles[index] : fallbackShortTitle(rawText, index)

    let text = rawText
    if (meta && meta.normalCues.length === steps.length && meta.demoCues.length === steps.length) {
      text = isDemoMode
        ? meta.demoCues[index](dur)
        : meta.normalCues[index](dur, standardTotalSec)
    } else if (isDemoMode) {
      text = `演示预览（本步 ${dur} 秒）：${rawText}`
    }

    return {
      index,
      shortTitle,
      rawText,
      text,
      durationSeconds: dur,
      startSecond,
      endSecond,
    }
  })
}

/**
 * Compute active step index (0-based) given totalSeconds and remainingSeconds.
 */
export function getActiveStepIndex(
  allocatedSteps: AllocatedExerciseStep[],
  totalSeconds: number,
  remainingSeconds: number
): number {
  if (allocatedSteps.length === 0) return 0
  const elapsed = Math.max(0, totalSeconds - remainingSeconds)
  for (let i = 0; i < allocatedSteps.length; i++) {
    if (elapsed < allocatedSteps[i].endSecond) {
      return i
    }
  }
  return allocatedSteps.length - 1
}
