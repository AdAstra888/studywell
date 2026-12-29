import type { ExerciseItem } from '@/types/studywell'

export interface AllocatedExerciseStep {
  index: number
  shortTitle: string
  text: string
  durationSeconds: number
  startSecond: number
  endSecond: number
}

interface BuiltInStepMeta {
  shortTitles: string[]
  /** Normal-mode weights (exact normal durations when totalSeconds matches their sum) */
  weights: number[]
}

/**
 * Step metadata strictly aligned with the 6 built-in exercises in
 * SourceCode/frontend/src/data/mockData.ts and SourceCode/backend/app/db.py.
 * Preserves exact repo semantics:
 * - ex_cervical_relax (60s, 4 steps)
 * - ex_eye_20_20_20 (20s, 3 steps)
 * - ex_shoulder_stretch (60s, 4 steps)
 * - ex_wrist_flex (30s, 4 steps — downward wrist stretch, never wrist circles)
 * - ex_ankle_pump (40s, 4 steps — toe-lift / ankle pump)
 * - ex_breathing_444 (36s, 4 steps — 4-4-4 breathing, never 4-7-8)
 */
const BUILT_IN_STEP_META: Record<string, BuiltInStepMeta> = {
  ex_cervical_relax: {
    shortTitles: ['端坐沉肩', '颈后拉伸', '左右侧屈', '缓息重复'],
    weights: [10, 15, 20, 15],
  },
  ex_eye_20_20_20: {
    shortTitles: ['移开视线', '远眺6米', '眨眼注视'],
    weights: [3, 5, 12],
  },
  ex_shoulder_stretch: {
    shortTitles: ['十指交叉', '吸气上举', '呼气放松', '均匀重复'],
    weights: [10, 15, 15, 20],
  },
  ex_wrist_flex: {
    shortTitles: ['掌心下压', '翻掌上拉', '握拳张开', '左右交替'],
    weights: [8, 8, 7, 7],
  },
  ex_ankle_pump: {
    shortTitles: ['坐直平放', '勾起脚尖', '踮起脚尖', '交替重复'],
    weights: [6, 10, 10, 14],
  },
  ex_breathing_444: {
    shortTitles: ['缓慢吸气', '屏息保持', '缓慢呼气', '重复练习'],
    weights: [4, 4, 4, 24],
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

  // Fast-path exact match when all weights are positive integers summing to safeTotal
  if (
    Math.round(weightSum) === safeTotal &&
    positiveWeights.every((w) => Number.isInteger(w) && w >= 1)
  ) {
    return [...positiveWeights]
  }

  if (safeTotal < n) {
    // Edge case: fewer seconds than steps — give 1s to the highest-weight steps
    const ranked = positiveWeights
      .map((w, idx) => ({ w, idx }))
      .sort((a, b) => b.w - a.w || a.idx - b.idx)
    const out = Array<number>(n).fill(0)
    for (let i = 0; i < safeTotal; i++) {
      out[ranked[i].idx] = 1
    }
    return out
  }

  // Reserve 1 second per step, then distribute remaining seconds by Hamilton / largest remainder
  const base = Array<number>(n).fill(1)
  const remaining = safeTotal - n
  if (remaining === 0) return base

  const rawExtras = positiveWeights.map((w) => (remaining * w) / weightSum)
  const floored = rawExtras.map((v) => Math.floor(v))
  let leftover = remaining - floored.reduce((acc, v) => acc + v, 0)

  const order = rawExtras
    .map((v, idx) => ({ frac: v - floored[idx], weight: positiveWeights[idx], idx }))
    .sort((a, b) => b.frac - a.frac || b.weight - a.weight || a.idx - b.idx)

  for (let i = 0; i < leftover; i++) {
    floored[order[i % n].idx] += 1
  }

  return base.map((b, idx) => b + floored[idx])
}

/**
 * Build ordered step schedule with real per-step durations summing strictly to totalSeconds.
 */
export function buildAllocatedExerciseSteps(
  exercise: Pick<ExerciseItem, 'id' | 'steps'>,
  totalSeconds: number
): AllocatedExerciseStep[] {
  const steps = exercise.steps.length > 0 ? exercise.steps : ['按提示缓慢完成本次放松动作。']
  const meta = BUILT_IN_STEP_META[exercise.id]
  const weights =
    meta && meta.weights.length === steps.length ? meta.weights : Array<number>(steps.length).fill(1)

  const durations = apportionStepDurations(totalSeconds, weights)
  let cursor = 0
  return steps.map((text, index) => {
    const dur = durations[index] ?? 0
    const startSecond = cursor
    const endSecond = cursor + dur
    cursor = endSecond
    const shortTitle =
      meta && meta.shortTitles[index] ? meta.shortTitles[index] : fallbackShortTitle(text, index)
    return {
      index,
      shortTitle,
      text,
      durationSeconds: dur,
      startSecond,
      endSecond,
    }
  })
}

/**
 * Compute active step index (0-based) given totalSeconds and remainingSeconds.
 * Transitions deterministically as countdown progresses.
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
