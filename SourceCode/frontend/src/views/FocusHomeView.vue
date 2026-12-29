<script setup lang="ts">
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { Play, Pause, Square, BellRing, Clock3, Activity, ArrowRight } from 'lucide-vue-next'
import DeskStickers from '@/components/DeskStickers.vue'
import {
  formatFocusDurationLabel,
  formatSecondsClock,
  toShanghaiDateKey,
  useStudyWellStore,
} from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

const demoFocusPresets = [
  { sec: 10, label: '10秒' },
  { sec: 15, label: '15秒' },
  { sec: 30, label: '30秒' },
]

const normalFocusPresets = [
  { min: 25, label: '25分钟' },
  { min: 45, label: '45分钟' },
  { min: 60, label: '60分钟' },
]

// Focus-calm mode (E whitespace) activates when leaving idle into running / paused
const isFocusCalm = computed(
  () => store.phase.value === 'running' || store.phase.value === 'paused'
)

// Ring geometry matching D's tactile framed circular clock
const ringRadius = 114
const ringCircumference = 2 * Math.PI * ringRadius
const ringOffset = computed(() => {
  if (store.isSwitchingMode.value) return ringCircumference
  if (store.phase.value === 'idle') return 0
  const pct = Math.max(0, Math.min(100, store.focusProgressPercent.value))
  // Keep a small visible starting cap at 0% once started so active progress reads immediately
  const visualPct = pct <= 0 ? 1.5 : pct
  return ringCircumference * (1 - visualPct / 100)
})

const ringStrokeColor = computed(() => {
  if (store.isSwitchingMode.value) return '#94a3b8'
  if (store.phase.value === 'idle') return 'var(--home-ring-idle)'
  return 'var(--home-ring-active)'
})

const phaseBadge = computed(() => {
  if (store.isSwitchingMode.value) {
    return {
      text: '正在同步模式状态…',
      cls: 'bg-slate-100 text-slate-700 border-slate-300',
    }
  }
  switch (store.phase.value) {
    case 'running':
      return {
        text: '专注计时中',
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      }
    case 'paused':
      return {
        text: '已暂停 · 计时已停止',
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
      }
    case 'reminding':
      return store.reminderPopupVisible.value
        ? { text: '柔和提醒已弹出', cls: 'bg-sky-100 text-sky-900 border-sky-300' }
        : { text: '有未处理提醒', cls: 'bg-sky-100 text-sky-900 border-sky-300' }
    case 'snoozed':
      return {
        text: '提醒已延后等待中',
        cls: 'bg-amber-100 text-amber-900 border-amber-300',
      }
    case 'exercising':
      return {
        text: '微运动跟练中',
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
      }
    default:
      return {
        text: '准备就绪 · 轻提醒',
        cls: 'bg-slate-100 text-slate-700 border-slate-300',
      }
  }
})

const pendingReminderExerciseTitle = computed(() => {
  const id = store.activeReminder.value?.recommendedExerciseId
  return (id ? store.findExerciseById(id)?.title : undefined) ?? '推荐微运动'
})

const recommendedQuickExercise = computed(() => {
  const list = store.exercises.value
  if (list.length === 0) return null
  const idx = store.activities.value.length % list.length
  return list[idx] ?? list[0]
})

const plannedNextSeconds = computed(() =>
  store.isDemoMode.value
    ? store.settings.value.demoFocusSeconds
    : store.settings.value.normalFocusMinutes * 60
)

const todayKey = computed(
  () => store.overallSummary.value.todayStats.date || toShanghaiDateKey(new Date())
)

const todayFocusLabel = computed(() => {
  if (store.isSwitchingMode.value) return '同步中…'
  return formatFocusDurationLabel(store.overallSummary.value.todayStats.focusSeconds)
})

const todayExerciseCount = computed(() => {
  if (store.isSwitchingMode.value) return 0
  return store.overallSummary.value.todayStats.completedBreakCount
})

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

const handleStartQuickExercise = () => {
  const target = recommendedQuickExercise.value
  if (!target) {
    void router.push('/exercises')
    return
  }
  store.startQuickExercise(target)
}
</script>

<template>
  <section
    data-testid="home-desk-canvas"
    class="home-desk-canvas px-4 py-5 sm:px-7 sm:py-6"
    :data-today="todayKey"
  >
    <!-- Dotted desk paper layer (smoothly fades out in Focus Calm state) -->
    <div
      data-testid="home-desk-dots"
      class="home-desk-dots"
      :class="{ 'is-calm-hidden': isFocusCalm }"
      aria-hidden="true"
    ></div>

    <!-- Inline Unhandled Reminder Entry (A02: preserved intact) -->
    <div
      v-if="
        store.phase.value === 'reminding' &&
        store.activeReminder.value &&
        !store.reminderPopupVisible.value
      "
      data-testid="pending-reminder-entry"
      class="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-900"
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

    <!-- Snooze Countdown Alert Banner (preserved intact) -->
    <div
      v-if="store.phase.value === 'snoozed'"
      data-testid="snooze-status-banner"
      class="relative z-10 mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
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
        class="inline-flex min-h-[44px] min-w-[88px] items-center justify-center rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        @click="store.cancelSnooze"
      >
        取消延后
      </button>
    </div>

    <!-- Main Desk Stage: Stickers + Pixel-Locked Hero Clock & Controls -->
    <div class="relative z-10 flex flex-col items-center pt-3 pb-4 sm:pt-5 sm:pb-6">
      <!-- 4 Original Stationery Stickers (smoothly fade out in Focus Calm) -->
      <DeskStickers :faded="isFocusCalm" />

      <!-- Hero Core: Strictly top-anchored geometry for zero layout shift across idle/running/paused -->
      <div class="relative z-10 flex w-full max-w-md flex-col items-center">
        <!-- Central Circular Ring Clock (position & size locked) -->
        <div
          data-testid="focus-dial"
          class="focus-dial relative flex h-[232px] w-[232px] shrink-0 items-center justify-center sm:h-[264px] sm:w-[264px]"
        >
          <svg
            class="h-full w-full"
            viewBox="0 0 286 286"
            fill="none"
            aria-hidden="true"
          >
            <!-- Outer Exist-style framed disc -->
            <circle
              cx="143"
              cy="143"
              r="134"
              fill="var(--color-white)"
              stroke="var(--home-ink-border)"
              stroke-width="4"
            />
            <!-- Soft theme tint track -->
            <circle
              cx="143"
              cy="143"
              :r="ringRadius"
              fill="none"
              stroke="var(--home-ring-track)"
              stroke-width="18"
            />
            <!-- Active / Idle progress arc (clockwise from 12 o'clock) -->
            <circle
              cx="143"
              cy="143"
              :r="ringRadius"
              fill="none"
              :stroke="ringStrokeColor"
              stroke-width="14"
              stroke-linecap="round"
              :stroke-dasharray="ringCircumference"
              :stroke-dashoffset="ringOffset"
              transform="rotate(-90 143 143)"
              class="transition-[stroke-dashoffset,stroke] duration-500"
            />
            <!-- Inner crisp dial border -->
            <circle
              cx="143"
              cy="143"
              r="105"
              fill="var(--color-white)"
              stroke="var(--home-ink-border)"
              stroke-width="3"
            />
            <!-- Subtle inner tick ring -->
            <circle
              cx="143"
              cy="143"
              r="93"
              fill="none"
              stroke="var(--home-ink-border)"
              stroke-width="1.5"
              stroke-dasharray="3 10"
              stroke-linecap="round"
              opacity="0.28"
            />
            <!-- Signature 12 o'clock marker dot -->
            <circle
              cx="143"
              cy="29"
              r="7"
              fill="var(--color-white)"
              stroke="var(--home-ink-border)"
              stroke-width="3"
            />
          </svg>

          <!-- Centered Dial Readout (fixed inner slot heights prevent any vertical jitter) -->
          <div class="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">
            <span
              data-testid="focus-clock"
              class="font-mono text-[44px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums sm:text-[54px]"
            >
              {{
                store.isSwitchingMode.value
                  ? '--:--'
                  : formatSecondsClock(store.focusRemainingSeconds.value)
              }}
            </span>

            <span
              data-testid="timer-phase-badge"
              class="mt-2.5 inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold whitespace-nowrap"
              :class="phaseBadge.cls"
            >
              {{ phaseBadge.text }}
            </span>

            <span
              class="mt-1.5 flex h-4 items-center justify-center text-[11px] font-medium text-slate-600"
            >
              <template v-if="store.isSwitchingMode.value">
                正在同步计时状态…
              </template>
              <template
                v-else-if="
                  store.currentSession.value &&
                  (store.phase.value === 'running' || store.phase.value === 'paused')
                "
              >
                <span data-testid="elapsed-focus-readout">
                  已有效专注 {{ store.currentSession.value.elapsedFocusSeconds }} 秒
                </span>
              </template>
              <template v-else-if="store.isDemoMode.value">
                加速 {{ store.settings.value.demoFocusSeconds }} 秒 · 到点轻提醒
              </template>
              <template v-else>
                目标 {{ store.settings.value.normalFocusMinutes }} 分钟
              </template>
            </span>
          </div>
        </div>

        <!-- Duration Preset Row (reserved fixed slot; fades smoothly in focus calm so CTA never shifts) -->
        <div
          data-testid="focus-duration-row"
          role="group"
          aria-label="选择专注时长"
          class="home-calm-fade mt-4 flex min-h-[44px] items-center justify-center gap-2 sm:gap-3"
          :class="{ 'is-calm-hidden': isFocusCalm || store.isSwitchingMode.value }"
        >
          <template v-if="store.isDemoMode.value">
            <button
              v-for="preset in demoFocusPresets"
              :key="preset.sec"
              type="button"
              :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
              class="home-dur-pill"
              :class="{ 'is-selected': store.settings.value.demoFocusSeconds === preset.sec }"
              @click="handleSelectDemoPreset(preset.sec)"
            >
              {{ preset.label }}
            </button>
          </template>
          <template v-else>
            <button
              v-for="preset in normalFocusPresets"
              :key="preset.min"
              type="button"
              :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
              class="home-dur-pill"
              :class="{ 'is-selected': store.settings.value.normalFocusMinutes === preset.min }"
              @click="handleSelectNormalPreset(preset.min)"
            >
              {{ preset.label }}
            </button>
          </template>
        </div>

        <!-- Main CTA Row (strictly single-row fixed 50px height on desktop & mobile 360/390/430) -->
        <div
          data-testid="focus-cta-row"
          class="mt-3.5 flex h-[50px] w-full flex-nowrap items-center justify-center gap-2.5"
        >
          <button
            v-if="store.phase.value === 'idle' || store.phase.value === 'reminding' || store.phase.value === 'snoozed' || store.phase.value === 'exercising'"
            type="button"
            data-testid="btn-start-focus"
            :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
            class="home-cta-primary flex min-w-[204px] items-center justify-center gap-2 px-7 text-[15px] font-extrabold tracking-wide whitespace-nowrap sm:min-w-[224px] sm:text-base"
            @click="handleStartFocus"
          >
            <Play class="h-4 w-4 shrink-0 fill-current" />
            <span>{{ store.isSwitchingMode.value ? '正在切换模式…' : '开始专注' }}</span>
          </button>

          <button
            v-if="store.phase.value === 'running'"
            type="button"
            data-testid="btn-pause-focus"
            :disabled="store.isSwitchingMode.value"
            class="home-cta-pause flex min-w-[132px] items-center justify-center gap-1.5 px-5 text-sm font-extrabold whitespace-nowrap sm:min-w-[152px] sm:text-[15px]"
            @click="store.pauseFocus()"
          >
            <Pause class="h-4 w-4 shrink-0" />
            <span>暂停专注</span>
          </button>

          <button
            v-if="store.phase.value === 'paused'"
            type="button"
            data-testid="btn-resume-focus"
            :disabled="store.isSwitchingMode.value"
            class="home-cta-primary flex min-w-[132px] items-center justify-center gap-1.5 px-5 text-sm font-extrabold whitespace-nowrap sm:min-w-[152px] sm:text-[15px]"
            @click="store.resumeFocus()"
          >
            <Play class="h-4 w-4 shrink-0 fill-current" />
            <span>继续专注</span>
          </button>

          <button
            v-if="store.phase.value === 'running' || store.phase.value === 'paused'"
            type="button"
            data-testid="btn-end-focus"
            :disabled="store.isSwitchingMode.value"
            class="home-cta-secondary flex min-w-[116px] items-center justify-center gap-1.5 px-4 text-sm font-bold whitespace-nowrap sm:min-w-[134px]"
            @click="handleEndManually"
          >
            <Square class="h-3.5 w-3.5 shrink-0" />
            <span>结束本次</span>
          </button>
        </div>

        <!-- Demo-only quick trigger (always below CTA row in its own slot so CTA never shifts) -->
        <div
          v-if="store.isDemoMode.value"
          class="mt-3 flex min-h-[44px] items-center justify-center"
        >
          <button
            v-if="
              !store.isSwitchingMode.value &&
              store.phase.value !== 'snoozed' &&
              store.phase.value !== 'reminding' &&
              store.phase.value !== 'exercising'
            "
            type="button"
            data-testid="btn-trigger-reminder-now"
            :disabled="store.isSwitchingMode.value"
            class="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
            @click="store.triggerReminderNowForDemo()"
          >
            <BellRing class="h-3.5 w-3.5 shrink-0" />
            <span>演示到点（会生成专注记录）</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Bottom Lightweight Today's Timeline Card (preserved in DOM flow; smoothly fades out in Focus Calm) -->
    <div
      data-testid="today-timeline"
      class="home-timeline-card home-calm-fade relative z-10 mt-2 px-4 py-3.5 sm:px-6 sm:py-4"
      :class="{ 'is-calm-hidden': isFocusCalm }"
    >
      <div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between lg:gap-5">
        <div class="flex flex-wrap items-center gap-2.5 shrink-0">
          <span
            data-testid="today-focus-stat"
            class="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold whitespace-nowrap"
            style="background-color: var(--stat-focus-bg); color: var(--stat-focus-text);"
          >
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full border"
              style="background-color: var(--stat-focus-dot); border-color: var(--home-ink-border);"
            ></span>
            <span>今日专注 {{ todayFocusLabel }}</span>
          </span>

          <span
            data-testid="today-exercise-stat"
            class="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold whitespace-nowrap"
            style="background-color: var(--stat-move-bg); color: var(--stat-move-text);"
          >
            <span
              class="h-2.5 w-2.5 shrink-0 rounded-full border"
              style="background-color: var(--stat-move-dot); border-color: var(--home-ink-border);"
            ></span>
            <span>微运动 {{ todayExerciseCount }} 次</span>
          </span>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
          <span
            data-testid="today-timeline-next"
            class="inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
            style="
              background-color: var(--tl-next-bg);
              color: var(--tl-next-text);
              border: 1.8px dashed var(--tl-next-border);
            "
          >
            下一段 {{ formatSecondsClock(plannedNextSeconds) }}
          </span>

          <button
            type="button"
            data-testid="btn-quick-exercise"
            :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
            class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold whitespace-nowrap text-emerald-800 transition hover:bg-emerald-100"
            @click="handleStartQuickExercise"
          >
            <Activity class="h-3.5 w-3.5 shrink-0" />
            <span>来一组微运动</span>
          </button>

          <button
            type="button"
            data-testid="btn-goto-records"
            class="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold whitespace-nowrap text-slate-700 transition hover:bg-slate-100"
            @click="router.push('/records')"
          >
            <span>看板</span>
            <ArrowRight class="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
