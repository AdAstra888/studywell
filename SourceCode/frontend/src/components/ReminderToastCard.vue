<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Sparkles, Clock3, SkipForward, PlayCircle, RefreshCw } from 'lucide-vue-next'
import { CATEGORY_STYLE_META, useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const store = useStudyWellStore()
const { showToast } = useToast()

const selectedExerciseId = ref<string>('')
const isSubmitting = ref(false)

watch(
  () => [
    store.activeReminder.value?.sessionId,
    store.activeReminder.value?.roundNo,
    store.activeReminder.value?.attemptNo,
    store.activeReminder.value?.recommendedExerciseId,
  ],
  ([, , , recId]) => {
    isSubmitting.value = false
    if (recId && typeof recId === 'string') {
      selectedExerciseId.value = recId
    } else if (store.exercises.value[0]) {
      selectedExerciseId.value = store.exercises.value[0].id
    }
  },
  { immediate: true }
)

const selectedExercise = computed(() => {
  const id = selectedExerciseId.value || store.activeReminder.value?.recommendedExerciseId
  return (id ? store.findExerciseById(id) : undefined) ?? store.exercises.value[0] ?? null
})

const snoozeLabel = computed(() =>
  store.isDemoMode.value
    ? `${store.settings.value.demoSnoozeSeconds} 秒后提醒`
    : `延后 ${store.settings.value.normalSnoozeMinutes} 分钟`
)

const handleSelectExerciseChange = (event: Event) => {
  const nextId = (event.target as HTMLSelectElement).value
  if (!nextId) return
  selectedExerciseId.value = nextId
  store.selectReminderExercise(nextId)
}

const handleCycleExercise = () => {
  const list = store.exercises.value
  if (list.length <= 1) return
  const currentId = selectedExercise.value?.id
  const idx = list.findIndex((item) => item.id === currentId)
  const next = list[(idx + 1) % list.length]
  if (!next) return
  selectedExerciseId.value = next.id
  store.selectReminderExercise(next.id)
}

const handleStartExercise = async () => {
  if (isSubmitting.value) return
  isSubmitting.value = true
  try {
    await store.acceptReminderAndStartExercise(selectedExercise.value?.id)
  } finally {
    isSubmitting.value = false
  }
}

const handleSnooze = async () => {
  if (isSubmitting.value) return
  isSubmitting.value = true
  try {
    const ok = await store.snoozeReminder()
    if (ok) {
      showToast(
        store.isDemoMode.value
          ? `已柔和延后：演示模式下 ${store.settings.value.demoSnoozeSeconds} 秒后再次提醒（延后不计入达标率分母）`
          : `已柔和延后 ${store.settings.value.normalSnoozeMinutes} 分钟，届时将再次提醒`,
        'info'
      )
    }
  } finally {
    isSubmitting.value = false
  }
}

const handleContinue = async () => {
  if (isSubmitting.value) return
  isSubmitting.value = true
  try {
    const ok = await store.skipAndContinue()
    if (ok) {
      showToast('已记 1 次跳过，下一轮专注已开始。', 'info')
    }
  } finally {
    isSubmitting.value = false
  }
}

const handleSkip = async () => {
  if (isSubmitting.value) return
  isSubmitting.value = true
  try {
    const recorded = await store.skipReminder()
    if (recorded) {
      showToast('已跳过本次提醒（不生成完成记录，仅计入跳过次数与达标率分母）', 'warning')
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <Transition name="fade-slide">
    <aside
      v-if="
        store.phase.value === 'reminding' &&
        store.activeReminder.value &&
        store.reminderPopupVisible.value
      "
      data-testid="gentle-reminder-card"
      role="status"
      aria-live="polite"
      class="sw-reminder-card fixed right-3 bottom-20 left-3 z-40 max-h-[calc(100dvh-6rem)] overflow-y-auto p-4 backdrop-blur-md sm:right-6 sm:bottom-6 sm:left-auto sm:w-[420px] sm:p-5"
    >
      <div class="flex items-start gap-3">
        <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
          <Sparkles class="h-5 w-5" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-sm font-semibold text-slate-900">柔和休息提醒</span>
            <span
              v-if="store.activeReminder.value.attemptNo > 1"
              data-testid="reminder-snoozed-badge"
              class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800"
            >
              第 {{ store.activeReminder.value.attemptNo }} 次提醒（延后复弹）
            </span>
            <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
              低打扰 · 非阻塞
            </span>
          </div>
          <p class="mt-1 text-xs leading-relaxed text-slate-600">
            {{ store.activeReminder.value.reasonText }}
          </p>
        </div>
      </div>

      <div
        v-if="selectedExercise"
        class="mt-3 rounded-2xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span
            data-testid="reminder-selected-exercise-title"
            class="min-w-0 truncate text-xs font-semibold text-slate-800"
          >
            推荐动作：{{ selectedExercise.title }}
          </span>
          <span class="shrink-0 text-[11px] font-medium text-emerald-700">
            <template v-if="store.isDemoMode.value">
              演示 {{ selectedExercise.demoDurationSeconds }} 秒（原 {{ selectedExercise.durationSeconds }} 秒）
            </template>
            <template v-else>
              约 {{ selectedExercise.durationSeconds }} 秒
            </template>
          </span>
        </div>
        <p class="mt-1 text-xs text-slate-500">{{ selectedExercise.sceneTip }}</p>

        <!-- Switch micro-exercise before accepting -->
        <div v-if="store.exercises.value.length > 1" class="mt-2.5 flex items-center gap-2">
          <label class="sr-only" for="reminder-exercise-select">切换本次微运动动作</label>
          <select
            id="reminder-exercise-select"
            data-testid="reminder-exercise-select"
            :value="selectedExercise.id"
            class="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500"
            @change="handleSelectExerciseChange"
          >
            <option v-for="ex in store.exercises.value" :key="ex.id" :value="ex.id">
              {{ ex.title }}（{{ CATEGORY_STYLE_META[ex.category].label }}）
            </option>
          </select>
          <button
            type="button"
            data-testid="reminder-switch-exercise"
            class="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-semibold whitespace-nowrap text-emerald-700 transition hover:bg-emerald-50"
            @click="handleCycleExercise"
          >
            <RefreshCw class="h-3.5 w-3.5 shrink-0" />
            <span>换一个</span>
          </button>
        </div>
      </div>

      <div class="mt-3.5 flex flex-col gap-2">
        <button
          type="button"
          data-testid="reminder-start-exercise"
          :disabled="isSubmitting"
          class="sw-brand-solid flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold shadow-sm transition active:scale-[0.99]"
          @click="handleStartExercise"
        >
          <PlayCircle class="h-4 w-4" />
          接受并开始微运动
        </button>
        <button
          type="button"
          data-testid="reminder-continue"
          :disabled="isSubmitting"
          class="sw-theme-tint-btn flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold active:scale-[0.99]"
          @click="handleContinue"
        >
          <SkipForward class="h-4 w-4 shrink-0" />
          <span>跳过并继续专注</span>
        </button>
        <p class="text-center text-xs text-slate-600">
          立即开始下一轮 · 两种跳过均记 1 次，计入达标率分母
        </p>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="reminder-snooze"
            :disabled="isSubmitting"
            class="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-amber-200 bg-amber-50 px-2 py-2.5 text-xs font-semibold whitespace-nowrap text-amber-800 transition hover:bg-amber-100"
            @click="handleSnooze"
          >
            <Clock3 class="h-3.5 w-3.5 shrink-0" />
            <span>{{ snoozeLabel }}</span>
          </button>
          <button
            type="button"
            data-testid="reminder-skip"
            :disabled="isSubmitting"
            class="flex min-h-[44px] items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-2.5 text-xs font-medium whitespace-nowrap text-slate-600 transition hover:bg-slate-50"
            @click="handleSkip"
          >
            <SkipForward class="h-3.5 w-3.5 shrink-0" />
            <span>仅跳过，不再计时</span>
          </button>
        </div>
      </div>
    </aside>
  </Transition>
</template>
