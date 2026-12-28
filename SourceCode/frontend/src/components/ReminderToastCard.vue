<script setup lang="ts">
import { computed } from 'vue'
import { Sparkles, Clock3, SkipForward, PlayCircle } from 'lucide-vue-next'
import { useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const store = useStudyWellStore()
const { showToast } = useToast()

const recommendedExercise = computed(() => {
  const id = store.activeReminder.value?.recommendedExerciseId
  return (id ? store.findExerciseById(id) : undefined) ?? store.exercises.value[0] ?? null
})

const snoozeLabel = computed(() =>
  store.isDemoMode.value
    ? `${store.settings.value.demoSnoozeSeconds} 秒后提醒`
    : `延后 ${store.settings.value.normalSnoozeMinutes} 分钟`
)

const handleStartExercise = () => {
  store.acceptReminderAndStartExercise(recommendedExercise.value?.id)
}

const handleSnooze = () => {
  const ok = store.snoozeReminder()
  if (ok) {
    showToast(
      store.isDemoMode.value
        ? `已柔和延后：演示模式下 ${store.settings.value.demoSnoozeSeconds} 秒后再次提醒（延后不计入达标率分母）`
        : `已柔和延后 ${store.settings.value.normalSnoozeMinutes} 分钟，届时将再次提醒`,
      'info'
    )
  }
}

const handleContinue = () => {
  if (store.skipAndContinue()) {
    showToast('已记 1 次跳过，下一轮专注已开始。', 'info')
  }
}

const handleSkip = () => {
  const recorded = store.skipReminder()
  if (recorded) {
    showToast('已跳过本次提醒（不生成完成记录，仅计入跳过次数与达标率分母）', 'warning')
  }
}
</script>

<template>
  <Transition name="fade-slide">
    <aside
      v-if="store.phase.value === 'reminding' && store.activeReminder.value"
      data-testid="gentle-reminder-card"
      role="status"
      aria-live="polite"
      class="fixed right-3 bottom-20 left-3 z-40 max-h-[calc(100dvh-6rem)] overflow-y-auto rounded-3xl border border-emerald-200/90 bg-white/95 p-4 shadow-2xl shadow-emerald-950/10 backdrop-blur-md sm:right-6 sm:bottom-6 sm:left-auto sm:w-[410px] sm:p-5"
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
        v-if="recommendedExercise"
        class="mt-3 rounded-2xl border border-slate-100 bg-slate-50/90 px-3.5 py-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-semibold text-slate-800">
            推荐动作：{{ recommendedExercise.title }}
          </span>
          <span class="shrink-0 text-[11px] font-medium text-emerald-700">
            <template v-if="store.isDemoMode.value">
              演示 {{ recommendedExercise.demoDurationSeconds }} 秒（原 {{ recommendedExercise.durationSeconds }} 秒）
            </template>
            <template v-else>
              约 {{ recommendedExercise.durationSeconds }} 秒
            </template>
          </span>
        </div>
        <p class="mt-1 text-xs text-slate-500">{{ recommendedExercise.sceneTip }}</p>
      </div>

      <div class="mt-3.5 flex flex-col gap-2">
        <button
          type="button"
          data-testid="reminder-start-exercise"
          class="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#2e7d63] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.99]"
          @click="handleStartExercise"
        >
          <PlayCircle class="h-4 w-4" />
          接受并开始微运动
        </button>
        <button
          type="button"
          data-testid="reminder-continue"
          class="flex items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100"
          @click="handleContinue"
        >
          <SkipForward class="h-4 w-4" />
          跳过并继续专注
        </button>
        <p class="text-center text-xs text-slate-600">立即开始下一轮 · 两种跳过均记 1 次，计入达标率分母</p>
        <div class="grid grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="reminder-snooze"
            class="flex items-center justify-center gap-1 rounded-2xl border border-amber-200 bg-amber-50 px-2 py-2.5 text-xs font-semibold whitespace-nowrap text-amber-800 transition hover:bg-amber-100"
            @click="handleSnooze"
          >
            <Clock3 class="h-3.5 w-3.5 shrink-0" />
            <span>{{ snoozeLabel }}</span>
          </button>
          <button
            type="button"
            data-testid="reminder-skip"
            class="flex items-center justify-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-2.5 text-xs font-medium whitespace-nowrap text-slate-600 transition hover:bg-slate-50"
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
