<script setup lang="ts">
import { computed } from 'vue'
import type { ExerciseCategory } from '@/types/studywell'
import {
  CATEGORY_TO_POSE_KIND,
  poses,
  resolveStepPoseInfo,
  type PoseKind,
} from '@/data/poses'
import { resolveExerciseStickerSrc } from '@/data/exerciseStickers'

const props = withDefaults(
  defineProps<{
    id: string
    category?: ExerciseCategory
    variant?: 'card' | 'practice'
    stepIndex?: number
    stepDurationSeconds?: number
    isDemoMode?: boolean
  }>(),
  {
    category: undefined,
    variant: 'card',
    stepIndex: undefined,
    stepDurationSeconds: undefined,
    isDemoMode: false,
  }
)

const poseMeta = computed(() =>
  poses[props.id] ?? (props.id === 'ex_eye_relax' ? poses.ex_eye_20_20_20 : undefined)
)

const kind = computed<PoseKind>(() => {
  if (poseMeta.value) return poseMeta.value.kind
  if (props.category) return CATEGORY_TO_POSE_KIND[props.category] ?? 'neck'
  return 'neck'
})

const isPractice = computed(() => props.variant === 'practice')

const effectiveStep = computed(() => {
  const maxStep = kind.value === 'eye' ? 2 : 3
  if (!isPractice.value && props.stepIndex === undefined) {
    return poseMeta.value?.cardStepIndex ?? 0
  }
  const raw = props.stepIndex ?? 0
  return Math.min(maxStep, Math.max(0, raw))
})

const resolvedStepInfo = computed(() =>
  resolveStepPoseInfo(poseMeta.value, effectiveStep.value, {
    stepDurationSeconds: props.stepDurationSeconds,
    isDemoMode: props.isDemoMode,
  })
)

const stickerSrc = computed(() => resolveExerciseStickerSrc(props.id, props.category))

const ariaLabel = computed(() =>
  isPractice.value ? resolvedStepInfo.value.ariaLabel : (poseMeta.value?.label ?? '微运动手绘动作贴纸')
)

const callouts = computed(() => resolvedStepInfo.value.callouts)
</script>

<template>
  <figure
    class="micro-pose-figure"
    :class="isPractice ? 'micro-pose-figure--practice' : 'micro-pose-figure--card'"
    data-testid="pose"
    :data-exercise-id="id"
    :data-kind="kind"
    :data-pose-kind="kind"
    :data-pose-step="effectiveStep"
    :data-variant="variant"
  >
    <!-- Concise step cue label in practice mode -->
    <span
      v-if="isPractice && callouts.top"
      data-testid="pose-callout-top"
      class="micro-pose-guide-label"
    >
      {{ callouts.top }}
    </span>

    <div class="micro-pose-stage">
      <!-- Left concise direction callout (desktop practice only) -->
      <span
        v-if="isPractice && callouts.left"
        data-testid="pose-callout-left"
        class="micro-pose-callout micro-pose-callout--warn hidden sm:inline-flex"
      >
        {{ callouts.left }}
      </span>

      <!-- Original hand-drawn transparent PNG die-cut sticker -->
      <div class="micro-sticker-img-wrap">
        <img
          :src="stickerSrc"
          :alt="ariaLabel"
          data-testid="exercise-sticker-img"
          :data-exercise-id="id"
          class="micro-sticker-img"
          decoding="async"
          draggable="false"
        />
      </div>

      <!-- Right concise direction callout (desktop practice only) -->
      <span
        v-if="isPractice && callouts.right"
        data-testid="pose-callout-right"
        class="micro-pose-callout micro-pose-callout--accent hidden sm:inline-flex"
      >
        {{ callouts.right }}
      </span>
    </div>

    <!-- Mobile compact direction callouts row (practice mode on <640px) -->
    <div
      v-if="isPractice && (callouts.left || callouts.right)"
      class="mt-1 flex flex-wrap items-center justify-center gap-1.5 sm:hidden"
    >
      <span
        v-if="callouts.left"
        data-testid="pose-callout-left-mobile"
        class="micro-pose-callout micro-pose-callout--warn"
      >
        {{ callouts.left }}
      </span>
      <span
        v-if="callouts.right"
        data-testid="pose-callout-right-mobile"
        class="micro-pose-callout micro-pose-callout--accent"
      >
        {{ callouts.right }}
      </span>
    </div>
  </figure>
</template>
