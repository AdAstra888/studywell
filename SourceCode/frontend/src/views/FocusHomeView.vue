<script setup lang="ts">
import ExercisePose from '@/components/ExercisePose.vue'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import {
  Play,
  Pause,
  Square,
  BellRing,
  Clock3,
  ArrowRight,
  Sparkles,
  Activity,
  CheckCircle2,
} from 'lucide-vue-next'
import {
  CATEGORY_STYLE_META,
  formatFocusDurationLabel,
  formatSecondsClock,
  useStudyWellStore,
} from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

const demoFocusPresets = [
  { sec: 10, label: '10 秒（推荐演示）' },
  { sec: 15, label: '15 秒' },
  { sec: 30, label: '30 秒' },
]

const normalFocusPresets = [
  { min: 25, label: '25 分钟（番茄）' },
  { min: 45, label: '45 分钟（默认）' },
  { min: 60, label: '60 分钟（深度自习）' },
]

const ringRadius = 92
const ringCircumference = 2 * Math.PI * ringRadius
const ringOffset = computed(() => {
  if (store.isSwitchingMode.value) return ringCircumference
  const pct = store.focusProgressPercent.value / 100
  return ringCircumference * (1 - pct)
})

const phaseBadge = computed(() => {
  if (store.isSwitchingMode.value) {
    return { text: '正在同步模式状态…', cls: 'bg-slate-100 text-slate-600' }
  }
  switch (store.phase.value) {
    case 'running':
      return { text: '专注计时中', cls: 'bg-emerald-100 text-emerald-800' }
    case 'paused':
      return { text: '已暂停 · 计时已停止', cls: 'bg-amber-100 text-amber-800' }
    case 'reminding':
      return store.reminderPopupVisible.value
        ? { text: '柔和提醒已弹出', cls: 'bg-sky-100 text-sky-800' }
        : { text: '有未处理提醒', cls: 'bg-sky-100 text-sky-800' }
    case 'snoozed':
      return { text: '提醒已延后等待中', cls: 'bg-amber-100 text-amber-800' }
    case 'exercising':
      return { text: '微运动跟练中', cls: 'bg-emerald-100 text-emerald-800' }
    default:
      return { text: '准备就绪', cls: 'bg-slate-100 text-slate-600' }
  }
})

const pendingReminderExerciseTitle = computed(() => {
  const id = store.activeReminder.value?.recommendedExerciseId
  return (id ? store.findExerciseById(id)?.title : undefined) ?? '推荐微运动'
})

const quickExercises = computed(() => store.exercises.value.slice(0, 3))

const handleSelectDemoPreset = async (sec: number) => {
  const ok = await store.updateSettings({ demoFocusSeconds: sec })
  if (ok && store.phase.value === 'idle') {
    showToast(`演示模式专注计时已设为 ${sec} 秒`, 'info', 1800)
  }
}

const handleSelectNormalPreset = async (min: number) => {
  const ok = await store.updateSettings({ normalFocusMinutes: min })
  if (ok && store.phase.value === 'idle') {
    showToast(`正常模式专注时长已设为 ${min} 分钟`, 'info', 1800)
  }
}

const handleStartFocus = async () => {
  const started = await store.startFocus()
  if (!started) return
  showToast(
    store.isDemoMode.value
      ? `已开始专注（演示加速 ${store.settings.value.demoFocusSeconds} 秒后结束）`
      : `已开始 ${store.settings.value.normalFocusMinutes} 分钟专注自习`,
    'success'
  )
}

const handleEndManually = async () => {
  const wasActive = store.phase.value === 'running' || store.phase.value === 'paused'
  const ended = await store.endFocusManually()
  if (ended) {
    showToast(
      `已手动结束专注（本次有效专注 ${ended.elapsedFocusSeconds} 秒，不含暂停时间）`,
      'info'
    )
  } else if (!wasActive) {
    showToast('已复位当前状态', 'info', 1800)
  }
}
</script>

<template>
  <div class="grid grid-cols-1 gap-5 lg:grid-cols-12">
    <!-- Left / Primary Column: Focus Timer -->
    <section
      class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-7 lg:col-span-7"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-lg font-bold text-slate-900 sm:text-xl">自习专注计时</h1>
          <p class="mt-0.5 text-xs text-slate-500">
            到点按设置提醒。页面弹窗支持延后、跳过或跟练。
          </p>
        </div>
        <span
          data-testid="timer-phase-badge"
          class="rounded-full px-3 py-1 text-xs font-semibold"
          :class="phaseBadge.cls"
        >
          {{ phaseBadge.text }}
        </span>
      </div>

      <!-- Inline Unhandled Reminder Entry (shown when floating popup was already displayed or owned by another tab) -->
      <div
        v-if="
          store.phase.value === 'reminding' &&
          store.activeReminder.value &&
          !store.reminderPopupVisible.value
        "
        data-testid="pending-reminder-entry"
        class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-sm text-emerald-900"
      >
        <div class="flex min-w-0 items-center gap-2.5">
          <BellRing class="h-4 w-4 shrink-0 text-emerald-700" />
          <div class="min-w-0">
            <p class="font-semibold text-slate-900">有 1 条未处理的休息提醒</p>
            <p class="mt-0.5 truncate text-xs text-slate-600">
              推荐动作：{{ pendingReminderExerciseTitle }}，可随时处理或延后
            </p>
          </div>
        </div>
        <button
          type="button"
          data-testid="btn-open-pending-reminder"
          class="inline-flex min-h-[44px] min-w-[88px] shrink-0 items-center justify-center rounded-xl bg-[#2e7d63] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-800"
          @click="store.openPendingReminderCard()"
        >
          立即处理
        </button>
      </div>

      <!-- Snooze Countdown Alert Banner -->
      <div
        v-if="store.phase.value === 'snoozed'"
        data-testid="snooze-status-banner"
        class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
      >
        <div class="flex items-center gap-2">
          <Clock3 class="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            延后剩余
            <strong data-testid="snooze-countdown" class="font-mono text-base">
              {{ formatSecondsClock(store.snoozeRemainingSeconds.value) }}
            </strong>
            后按偏好提醒
          </span>
        </div>
        <button
          type="button"
          class="rounded-xl border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
          @click="store.cancelSnooze"
        >
          取消延后
        </button>
      </div>

      <!-- Timer Ring -->
      <div v-if="store.phase.value !== 'snoozed'" class="my-6 flex flex-col items-center justify-center">
        <div class="relative flex h-56 w-56 items-center justify-center sm:h-60 sm:w-60">
          <svg class="h-full w-full -rotate-90" viewBox="0 0 220 220" aria-hidden="true">
            <circle
              cx="110"
              cy="110"
              :r="ringRadius"
              fill="none"
              stroke="#e2e8f0"
              stroke-width="10"
            />
            <circle
              cx="110"
              cy="110"
              :r="ringRadius"
              fill="none"
              :stroke="
                store.isSwitchingMode.value
                  ? '#94a3b8'
                  : store.isDemoMode.value
                    ? '#d97706'
                    : 'var(--brand)'
              "
              stroke-width="10"
              stroke-linecap="round"
              :stroke-dasharray="ringCircumference"
              :stroke-dashoffset="ringOffset"
              class="transition-all duration-500"
            />
          </svg>
          <div class="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span
              data-testid="focus-clock"
              class="font-mono text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl"
            >
              {{
                store.isSwitchingMode.value
                  ? '--:--'
                  : formatSecondsClock(store.focusRemainingSeconds.value)
              }}
            </span>
            <span class="mt-2 text-xs text-slate-500">
              <template v-if="store.isSwitchingMode.value">
                正在同步模式状态…
              </template>
              <template v-else-if="store.isDemoMode.value">
                演示加速 {{ store.settings.value.demoFocusSeconds }} 秒 · 正常为 {{ store.settings.value.normalFocusMinutes }} 分钟
              </template>
              <template v-else>
                目标专注 {{ store.settings.value.normalFocusMinutes }} 分钟
              </template>
            </span>
            <span
              v-if="
                !store.isSwitchingMode.value &&
                store.currentSession.value &&
                (store.phase.value === 'running' || store.phase.value === 'paused')
              "
              data-testid="elapsed-focus-readout"
              class="mt-1 text-[11px] font-medium text-emerald-700"
            >
              已有效专注 {{ store.currentSession.value.elapsedFocusSeconds }} 秒
            </span>
          </div>
        </div>
      </div>

      <!-- Duration Preset Pills -->
      <div v-if="!store.isSwitchingMode.value" class="mb-5">
        <p class="mb-2 text-center text-xs font-medium text-slate-500">
          {{ store.isDemoMode.value ? '演示模式加速时长（秒）' : '正常模式真实专注时长（分钟）' }}
        </p>
        <div v-if="store.isDemoMode.value" class="flex flex-wrap justify-center gap-2">
          <button
            v-for="preset in demoFocusPresets"
            :key="preset.sec"
            type="button"
            :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
            class="rounded-xl border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
            :class="
              store.settings.value.demoFocusSeconds === preset.sec
                ? 'border-amber-400 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="handleSelectDemoPreset(preset.sec)"
          >
            {{ preset.label }}
          </button>
        </div>
        <div v-else class="flex flex-wrap justify-center gap-2">
          <button
            v-for="preset in normalFocusPresets"
            :key="preset.min"
            type="button"
            :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
            class="rounded-xl border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50"
            :class="
              store.settings.value.normalFocusMinutes === preset.min
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="handleSelectNormalPreset(preset.min)"
          >
            {{ preset.label }}
          </button>
        </div>
      </div>

      <!-- Main Control Buttons -->
      <div class="flex flex-wrap items-center justify-center gap-2.5">
        <button
          v-if="store.phase.value === 'idle'"
          type="button"
          data-testid="btn-start-focus"
          :disabled="store.isSwitchingMode.value"
          class="flex min-w-[160px] items-center justify-center gap-2 rounded-2xl bg-[#2e7d63] px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800 active:scale-[0.99]"
          @click="handleStartFocus"
        >
          <Play class="h-4 w-4" />
          {{ store.isSwitchingMode.value ? '正在切换模式…' : '开始专注' }}
        </button>

        <button
          v-if="store.phase.value === 'running'"
          type="button"
          data-testid="btn-pause-focus"
          :disabled="store.isSwitchingMode.value"
          class="flex min-w-[140px] items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-amber-600"
          @click="store.pauseFocus()"
        >
          <Pause class="h-4 w-4" />
          暂停专注
        </button>

        <button
          v-if="store.phase.value === 'paused'"
          type="button"
          data-testid="btn-resume-focus"
          :disabled="store.isSwitchingMode.value"
          class="flex min-w-[140px] items-center justify-center gap-2 rounded-2xl bg-[#2e7d63] px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-800"
          @click="store.resumeFocus()"
        >
          <Play class="h-4 w-4" />
          继续恢复
        </button>

        <button
          v-if="store.phase.value === 'running' || store.phase.value === 'paused'"
          type="button"
          data-testid="btn-end-focus"
          :disabled="store.isSwitchingMode.value"
          class="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
          @click="handleEndManually"
        >
          <Square class="h-3.5 w-3.5" />
          手动结束专注
        </button>

        <button
          v-if="
            !store.isSwitchingMode.value &&
            store.isDemoMode.value &&
            store.phase.value !== 'snoozed' &&
            store.phase.value !== 'reminding' &&
            store.phase.value !== 'exercising'
          "
          type="button"
          data-testid="btn-trigger-reminder-now"
          :disabled="store.isSwitchingMode.value"
          class="flex items-center justify-center gap-1.5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
          @click="store.triggerReminderNowForDemo()"
        >
          <BellRing class="h-4 w-4" />
          演示到点（会生成专注记录）
        </button>
      </div>

      <!-- Demo Mode Flow Hint -->
      <div
        v-if="!store.isSwitchingMode.value && store.isDemoMode.value"
        class="mt-6 rounded-2xl border border-slate-100 bg-slate-50/90 p-3.5 text-xs leading-relaxed text-slate-600"
      >
        <p class="flex items-center gap-1.5 font-semibold text-slate-800">
          <Sparkles class="h-3.5 w-3.5 text-amber-500" />
          3 分钟全链路演示路径
        </p>
        <p class="mt-1">
          开始专注（{{ store.settings.value.demoFocusSeconds }} 秒）→ 测试暂停/恢复 → 开启页面弹窗后等待到点 → 延后（{{ store.settings.value.demoSnoozeSeconds }} 秒后复弹）→ 接受并进入微运动（5 秒倒计时归零后手动确认完成）→ 前往「记录与看板」查看实时重算结果。
        </p>
      </div>
    </section>

    <!-- Right Column: Health Snapshot & Quick Micro-Exercises -->
    <div class="flex flex-col gap-5 lg:col-span-5">
      <!-- Health Snapshot Card -->
      <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div class="flex items-center justify-between">
          <h2 class="text-base font-bold text-slate-900">健康状态速览</h2>
          <button
            type="button"
            class="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            @click="router.push('/records')"
          >
            查看完整看板
            <ArrowRight class="h-3.5 w-3.5" />
          </button>
        </div>

        <div class="mt-4 grid grid-cols-2 gap-3">
          <div class="rounded-2xl bg-emerald-50/70 p-3.5">
            <p class="text-xs text-slate-500">整体休息达标率</p>
            <p
              data-testid="home-completion-rate"
              class="mt-1 text-2xl font-bold text-emerald-800"
            >
              {{ store.overallSummary.value.completionRateDisplay }}
            </p>
            <p
              data-testid="home-denominator"
              class="mt-1 text-[11px] leading-snug text-emerald-900/80"
            >
              {{ store.overallSummary.value.denominatorText }}
            </p>
          </div>

          <div class="rounded-2xl bg-slate-50 p-3.5">
            <p class="text-xs text-slate-500">今日有效专注</p>
            <p class="mt-1 text-2xl font-bold text-slate-900">
              {{ formatFocusDurationLabel(store.overallSummary.value.todayStats.focusSeconds) }}
            </p>
            <p class="mt-1 text-[11px] leading-snug text-slate-500">
              {{ store.overallSummary.value.todayDenominatorText }}
            </p>
          </div>
        </div>
      </section>

      <!-- Recommended Micro-Exercises -->
      <section class="flex-1 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div class="flex items-center justify-between">
          <div class="flex items-center gap-1.5">
            <Activity class="h-4 w-4 text-emerald-700" />
            <h2 class="text-base font-bold text-slate-900">随时来一组微运动</h2>
          </div>
          <button
            type="button"
            class="flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
            @click="router.push('/exercises')"
          >
            全部 6 类动作
            <ArrowRight class="h-3.5 w-3.5" />
          </button>
        </div>

        <div v-if="quickExercises.length > 0" class="mt-3.5 space-y-2.5">
          <div
            v-for="ex in quickExercises"
            :key="ex.id"
            class="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 transition hover:border-emerald-200 hover:bg-emerald-50/40"
          >
            <ExercisePose :id="ex.id" class="compact-pose" />
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span
                  class="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                  :class="[
                    CATEGORY_STYLE_META[ex.category].bgClass,
                    CATEGORY_STYLE_META[ex.category].textClass,
                  ]"
                >
                  {{ CATEGORY_STYLE_META[ex.category].label }}
                </span>
                <span class="text-[11px] text-slate-400">
                  {{
                    store.isDemoMode.value
                      ? `演示 ${ex.demoDurationSeconds} 秒（原 ${ex.durationSeconds} 秒）`
                      : `${ex.durationSeconds} 秒`
                  }}
                </span>
              </div>
              <p class="mt-1 truncate text-sm font-semibold text-slate-800">{{ ex.title }}</p>
              <p class="truncate text-xs text-slate-500">{{ ex.sceneTip }}</p>
            </div>
            <button
              type="button"
              class="shrink-0 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-emerald-700 shadow-2xs ring-1 ring-emerald-200 transition hover:bg-[#2e7d63] hover:text-white"
              :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
              @click="store.startQuickExercise(ex)"
            >
              跟练
            </button>
          </div>
        </div>
        <div
          v-else
          class="mt-4 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500"
        >
          动作库为空，可前往「微运动指导」新增或恢复内置动作库。
        </div>

        <p class="mt-3.5 flex items-center gap-1.5 text-[11px] text-slate-400">
          <CheckCircle2 class="h-3.5 w-3.5 text-emerald-600" />
          所有内置动作均适配自习室与宿舍静默场景，低打扰、无需器械
        </p>
      </section>
    </div>
  </div>
</template>
