import type { ExerciseCategory } from '@/types/studywell'

import cervicalSticker from '@/assets/exercises/ex_cervical_relax.png'
import shoulderSticker from '@/assets/exercises/ex_shoulder_stretch.png'
import eyeSticker from '@/assets/exercises/ex_eye_20_20_20.png'
import wristSticker from '@/assets/exercises/ex_wrist_flex.png'
import ankleSticker from '@/assets/exercises/ex_ankle_pump.png'
import breathingSticker from '@/assets/exercises/ex_breathing_444.png'

/**
 * Static ES imports for the 6 hand-drawn die-cut exercise stickers.
 * Keeps existing built-in exercise IDs untouched and supports alias `ex_eye_relax`.
 */
export const EXERCISE_STICKER_BY_ID: Record<string, string> = {
  ex_cervical_relax: cervicalSticker,
  ex_shoulder_stretch: shoulderSticker,
  ex_eye_20_20_20: eyeSticker,
  ex_eye_relax: eyeSticker,
  ex_wrist_flex: wristSticker,
  ex_ankle_pump: ankleSticker,
  ex_breathing_444: breathingSticker,
}

export const EXERCISE_STICKER_BY_CATEGORY: Record<ExerciseCategory, string> = {
  cervical: cervicalSticker,
  shoulder: shoulderSticker,
  eye: eyeSticker,
  wrist: wristSticker,
  ankle: ankleSticker,
  breathing: breathingSticker,
}

export function resolveExerciseStickerSrc(
  id: string,
  category?: ExerciseCategory
): string {
  if (EXERCISE_STICKER_BY_ID[id]) {
    return EXERCISE_STICKER_BY_ID[id]
  }
  if (category && EXERCISE_STICKER_BY_CATEGORY[category]) {
    return EXERCISE_STICKER_BY_CATEGORY[category]
  }
  return cervicalSticker
}
