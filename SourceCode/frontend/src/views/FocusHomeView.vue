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

interface TodayTimelineNode {
  id: string
  kind: 'focus' | 'exercise'
  timestampMs: number
  label: string
}

const MAX_VISIBLE_TIMELINE_NODES = 4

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

function formatShanghaiHHMM(iso: string): string {
  const ms = new Date(iso).getTime()
  if (!Number.isFinite(ms)) return '--:--'
  const shanghaiMs = ms + 8 * 60 * 60 * 1000
  return new Date(shanghaiMs).toISOString().slice(11, 16)
}

function formatNodeDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}秒`
  return `${Math.round(seconds / 60)}分`
}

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
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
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
        cls: 'bg-emerald-100 text-emerald-900 border-emerald-200',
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

const todayFocusSeconds = computed(() =>
  store.isSwitchingMode.value ? 0 : store.overallSummary.value.todayStats.focusSeconds
)

const todayFocusLabel = computed(() => {
  if (store.isSwitchingMode.value) return '同步中…'
  return formatFocusDurationLabel(todayFocusSeconds.value)
})

const todayExerciseCount = computed(() => {
  if (store.isSwitchingMode.value) return 0
  return store.overallSummary.value.todayStats.completedBreakCount
})

const todayFocusSessionCount = computed(() => {
  if (store.isSwitchingMode.value) return 0
  return store.overallSummary.value.todayStats.focusSessionCount
})

// Real chronological Today's Timeline (strictly filtered by active user + mode via store refs)
const allTodayTimelineNodes = computed<TodayTimelineNode[]>(() => {
  if (store.isSwitchingMode.value) return []
  const today = todayKey.value
  const list: TodayTimelineNode[] = []

  for (const s of store.sessions.value) {
    if (
      (s.status === 'completed' || s.status === 'ended') &&
      s.elapsedFocusSeconds > 0 &&
      s.endedAt !== null &&
      toShanghaiDateKey(s.endedAt) === today
    ) {
      const endMs = new Date(s.endedAt).getTime()
      const displayIso = s.startedAt ?? s.endedAt
      list.push({
        id: `f:${s.id}`,
        kind: 'focus',
        timestampMs: Number.isFinite(endMs) ? endMs : 0,
        label: `${formatShanghaiHHMM(displayIso)} 专注${formatNodeDuration(s.elapsedFocusSeconds)}`,
      })
    }
  }

  for (const a of store.activities.value) {
    if (a.completedAt !== null && toShanghaiDateKey(a.completedAt) === today) {
      const doneMs = new Date(a.completedAt).getTime()
      list.push({
        id: `m:${a.id}`,
        kind: 'exercise',
        timestampMs: Number.isFinite(doneMs) ? doneMs : 0,
        label: a.exerciseTitle,
      })
    }
  }

  list.sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs
    if (a.kind !== b.kind) return a.kind === 'focus' ? -1 : 1
    return a.id.localeCompare(b.id)
  })

  return list
})

const visibleTodayTimelineNodes = computed(() =>
  allTodayTimelineNodes.value.slice(-MAX_VISIBLE_TIMELINE_NODES)
)

const todayTimelineMeta = computed(() => {
  if (store.isSwitchingMode.value) return '正在同步今日记录…'
  const total = allTodayTimelineNodes.value.length
  if (total === 0) return '劳逸交替 · 开启今日第一段专注'
  const rounds = Math.max(todayFocusSessionCount.value, todayExerciseCount.value)
  if (total > MAX_VISIBLE_TIMELINE_NODES) {
    return `共 ${total} 条记录（显示近 ${MAX_VISIBLE_TIMELINE_NODES} 条）`
  }
  return `劳逸交替 · 已记录 ${rounds} 轮`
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
    class="home-desk-canvas px-4 py-4 sm:px-7 sm:py-5"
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
    <div class="relative z-10 flex flex-col items-center pt-[62px] pb-3.5 sm:pt-[64px] sm:pb-5 lg:pt-4">
      <!-- Original Stationery Stickers (4 on desktop >=1024px, 2 mini corner stickers on <1024px; smooth calm fade-out) -->
      <DeskStickers :faded="isFocusCalm" />

      <!-- Hero Core: Strictly top-anchored geometry for zero layout shift across idle/running/paused -->
      <div class="relative z-10 flex w-full max-w-md flex-col items-center">
        <!-- Central Circular Ring Clock (position & size locked) -->
        <div
          data-testid="focus-dial"
          class="focus-dial relative flex h-[220px] w-[220px] shrink-0 items-center justify-center sm:h-[252px] sm:w-[252px]"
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
              class="font-mono text-[42px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums sm:text-[52px]"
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
          class="home-calm-fade mt-3.5 flex min-h-[44px] items-center justify-center gap-2 sm:gap-3"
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
          class="mt-3 flex h-[50px] w-full flex-nowrap items-center justify-center gap-2.5"
        >
          <button
            v-if="
              store.phase.value === 'idle' ||
              store.phase.value === 'reminding' ||
              store.phase.value === 'snoozed' ||
              store.phase.value === 'exercising'
            "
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
          class="mt-2.5 flex min-h-[44px] items-center justify-center"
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
      class="home-timeline-card home-calm-fade relative z-10 mt-1.5 px-4 py-3.5 sm:px-6 sm:py-4"
      :class="{ 'is-calm-hidden': isFocusCalm }"
    >
      <!-- Top Row: Real Stats Capsules + Vertical Divider + Real Chronological Timeline Track -->
      <div class="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:gap-5">
        <!-- Real Stat Capsules -->
        <div class="flex flex-wrap items-center gap-2.5 shrink-0">
          <span
            data-testid="today-focus-stat"
            :data-focus-seconds="todayFocusSeconds"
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
            :data-exercise-count="todayExerciseCount"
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

        <!-- Subtle vertical divider on wide desktop -->
        <div class="home-tl-divider hidden lg:block" aria-hidden="true"></div>

        <!-- Real Chronological Timeline Track -->
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600">
            <span>今日时间线</span>
            <span data-testid="today-timeline-meta">{{ todayTimelineMeta }}</span>
          </div>

          <div
            data-testid="today-timeline-nodes"
            class="mt-2 flex flex-wrap items-center gap-2 lg:flex-nowrap"
          >
            <template v-if="store.isSwitchingMode.value">
              <span
                class="home-tl-node home-tl-node--empty max-w-full truncate"
              >
                正在同步今日时间线…
              </span>
            </template>

            <template v-else-if="visibleTodayTimelineNodes.length === 0">
              <span
                data-testid="today-timeline-empty"
                class="home-tl-node home-tl-node--empty max-w-full truncate"
              >
                今日尚未开始
              </span>
              <span class="home-tl-dash hidden sm:block" aria-hidden="true"></span>
            </template>

            <template v-else>
              <template v-for="node in visibleTodayTimelineNodes" :key="node.id">
                <span
                  :data-testid="`timeline-node-${node.kind}`"
                  class="home-tl-node max-w-full truncate"
                  :class="node.kind === 'focus' ? 'home-tl-node--focus' : 'home-tl-node--exercise'"
                  :title="node.label"
                >
                  {{ node.label }}
                </span>
                <span class="home-tl-dash hidden sm:block" aria-hidden="true"></span>
              </template>
            </template>

            <!-- Next Focus Segment Dashed Slot -->
            <span
              data-testid="today-timeline-next"
              class="home-tl-node home-tl-node--next shrink-0"
            >
              下一段 {{ store.isSwitchingMode.value ? '--:--' : formatSecondsClock(plannedNextSeconds) }}
            </span>
          </div>
        </div>
      </div>

      <!-- Lightweight Quick Action Footer: Micro-Exercise Quick Entry & Dashboard Link -->
      <div
        class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2.5"
      >
        <p class="text-xs font-medium text-slate-600">
          <template v-if="recommendedQuickExercise">
            自习室静默适配 · 推荐微运动：<strong class="font-bold text-slate-800">{{ recommendedQuickExercise.title }}</strong>
          </template>
          <template v-else>
            劳逸交替 · 随时来一组静默微运动
          </template>
        </p>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-quick-exercise"
            :disabled="store.isSwitchingMode.value || store.phase.value !== 'idle'"
            class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold whitespace-nowrap text-emerald-800 transition hover:bg-emerald-100"
            @click="handleStartQuickExercise"
          >
            <Activity class="h-3.5 w-3.5 shrink-0" />
            <span>来一组微运动</span>
          </button>

          <button
            type="button"
            data-testid="btn-goto-records"
            class="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-4 text-xs font-bold whitespace-nowrap text-slate-700 transition hover:bg-slate-100"
            @click="router.push('/records')"
          >
            <span>完整看板</span>
            <ArrowRight class="h-3.5 w-3.5 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
