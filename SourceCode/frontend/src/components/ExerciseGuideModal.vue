<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import ExercisePracticeStage from '@/components/ExercisePracticeStage.vue'
import { useStudyWellStore } from '@/store/studywellStore'

const route = useRoute()
const store = useStudyWellStore()

/**
 * When the user is already on /exercises, ExercisesView renders the A-edition
 * centered calm practice stage inline inside the warm desk canvas.
 * When exercising is triggered from Home ("来一组微运动") or from ReminderToastCard
 * on any other route (B03), this modal mounts the exact same A-edition calm stage
 * and returns cleanly to the user's original route upon exit or confirmation.
 */
const showModal = computed(
  () =>
    route.name !== 'exercises' &&
    store.phase.value === 'exercising' &&
    Boolean(store.activeExerciseSession.value)
)
</script>

<template>
  <Transition name="fade-slide">
    <div
      v-if="showModal"
      data-testid="exercise-guide-modal-backdrop"
      class="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-2.5 backdrop-blur-xs sm:p-5"
    >
      <div
        class="micro-desk-canvas is-practice-calm max-h-[94dvh] w-full max-w-4xl overflow-y-auto px-4 py-4 shadow-2xl sm:px-7 sm:py-6"
      >
        <ExercisePracticeStage />
      </div>
    </div>
  </Transition>
</template>
