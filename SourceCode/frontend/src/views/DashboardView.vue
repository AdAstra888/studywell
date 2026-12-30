<script setup lang="ts">
import { computed, ref } from 'vue'
import type { EChartsOption } from 'echarts'
import {
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Eraser,
  CheckCircle2,
  SkipForward,
  Clock3,
  BarChart3,
  AlertTriangle,
  X,
} from 'lucide-vue-next'
import {
  REMINDER_ACTION_LABELS,
  SESSION_STATUS_LABELS,
  type ActivityRecord,
} from '@/types/studywell'
import {
  CATEGORY_STYLE_META,
  formatFocusDurationLabel,
  toShanghaiDateKey,
  useStudyWellStore,
} from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'
import { resolvedAppearance } from '@/utils/appearance'
import EChartBox from '@/components/EChartBox.vue'
import ActivityEditorModal from '@/components/ActivityEditorModal.vue'

const store = useStudyWellStore()
const { showToast } = useToast()

const activeListTab = ref<'activities' | 'sessions' | 'reminders'>('activities')
const editorOpen = ref(false)
const editingRecord = ref<ActivityRecord | null>(null)
const confirmActionType = ref<'clear' | 'reset' | null>(null)
const confirmSubmitting = ref(false)

// Derive stable chronological focus ordinals (#1..#N) so session rows and reminder logs stay aligned
const sessionNumbers = computed(() => {
  const chronological = [...store.sessions.value]
    .reverse()
    .sort(
      (a, b) =>
        Date.parse(a.startedAt ?? a.createdAt) - Date.parse(b.startedAt ?? b.createdAt)
    )
  return new Map(chronological.map((s, index) => [s.id, index + 1]))
})

const confirmModalMeta = computed(() => {
  if (confirmActionType.value === 'clear') {
    if (store.isDemoMode.value) {
      return {
        title: '确认清空示例数据？',
        description:
          '将清空当前演示模式下的专注会话、提醒日志、微运动记录与反馈，刷新页面也会保持空白；正常模式记录与内置动作库不受影响。',
        confirmLabel: '确认清空',
        tone: 'danger' as const,
      }
    }
    return {
      title: '确认清空正常记录？',
      description:
        '将清空当前账号在正常模式下的专注会话、提醒日志、微运动记录与反馈；演示示例数据与内置动作库不受影响。',
      confirmLabel: '确认清空',
      tone: 'danger' as const,
    }
  }
  if (confirmActionType.value === 'reset') {
    return {
      title: '确认重置示例数据？',
      description:
        '将恢复演示模式的近 7 日默认示例数据（达标率 66.7% 基准），你的正常模式个人记录不受影响。',
      confirmLabel: '确认重置',
      tone: 'warning' as const,
    }
  }
  return null
})

const hasTrendData = computed(() => store.overallSummary.value.hasAny7dData)
const hasCompletedDistribution = computed(() => store.categoryDistribution.value.length > 0)

const trendOption = computed<EChartsOption>(() => {
  const days = store.dailyStats7d.value
  const t = resolvedAppearance.value
  return {
    tooltip: {
      trigger: 'axis',
      backgroundColor: t.cardHex,
      borderColor: t.slate200Hex,
      textStyle: { color: t.chartLabelTextHex },
    },
    legend: {
      bottom: 0,
      textStyle: { color: t.chartLegendTextHex, fontSize: 12 },
    },
    grid: {
      top: 28,
      right: 42,
      bottom: 58,
      left: 44,
    },
    xAxis: {
      type: 'category',
      data: days.map((d) => d.date.slice(5)),
      axisLine: { lineStyle: { color: t.chartAxisLineHex } },
      axisLabel: { color: t.chartAxisTextHex, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '专注(分)',
        minInterval: 10,
        nameTextStyle: { color: t.chartAxisTextHex, fontSize: 11 },
        splitLine: { lineStyle: { color: t.chartSplitLineHex } },
        axisLabel: { color: t.chartAxisTextHex, fontSize: 11 },
      },
      {
        type: 'value',
        name: '次数',
        minInterval: 1,
        nameTextStyle: { color: t.chartAxisTextHex, fontSize: 11 },
        splitLine: { show: false },
        axisLabel: { color: t.chartAxisTextHex, fontSize: 11 },
      },
    ],
    series: [
      {
        name: '专注时长(分钟)',
        type: 'bar',
        barMaxWidth: 26,
        itemStyle: { color: t.chartBarHex, borderRadius: [6, 6, 0, 0] },
        data: days.map((d) => Number((d.focusSeconds / 60).toFixed(1))),
      },
      {
        name: '已完成休息(次)',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        symbolSize: 8,
        itemStyle: { color: t.chartPrimaryLineHex },
        lineStyle: { width: 2.5, color: t.chartPrimaryLineHex },
        data: days.map((d) => d.completedBreakCount),
      },
      {
        name: '跳过提醒(次)',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        symbolSize: 6,
        itemStyle: { color: t.chartSkipLineHex },
        lineStyle: { width: 1.8, type: 'dashed', color: t.chartSkipLineHex },
        data: days.map((d) => d.skippedBreakCount),
      },
    ],
  }
})

const distributionOption = computed<EChartsOption>(() => {
  const dist = store.categoryDistribution.value
  const t = resolvedAppearance.value
  return {
    tooltip: {
      trigger: 'item',
      formatter: '{b}：{c} 次（{d}%）',
      backgroundColor: t.cardHex,
      borderColor: t.slate200Hex,
      textStyle: { color: t.chartLabelTextHex },
    },
    legend: {
      bottom: 0,
      textStyle: { color: t.chartLegendTextHex, fontSize: 11 },
    },
    series: [
      {
        name: '微运动部位分布',
        type: 'pie',
        radius: ['40%', '62%'],
        center: ['50%', '40%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 8,
          borderColor: t.chartPieBorderHex,
          borderWidth: 2,
        },
        label: {
          show: true,
          formatter: '{c}次',
          fontSize: 11,
          color: t.chartLabelTextHex,
        },
        labelLine: {
          lineStyle: {
            color: t.chartLabelLineHex,
          },
        },
        data: dist.map((item) => ({
          name: item.name,
          value: item.value,
          itemStyle: { color: item.color },
        })),
      },
    ],
  }
})

const openAddModal = () => {
  editingRecord.value = null
  editorOpen.value = true
}

const openEditModal = (rec: ActivityRecord) => {
  editingRecord.value = rec
  editorOpen.value = true
}

const handleDeleteActivity = async (rec: ActivityRecord) => {
  const ok = await store.deleteActivityRecord(rec.id)
  if (ok) {
    showToast(`已删除活动记录「${rec.exerciseTitle}」，达标率与图表已立即重算`, 'warning')
  }
}

const handleDeleteSession = async (id: string) => {
  const ok = await store.deleteStudySession(id)
  if (ok) {
    showToast('已删除专注会话及其关联提醒，统计与图表已实时同步', 'warning')
  }
}

const handleDeleteReminder = async (id: string) => {
  const ok = await store.deleteReminderLog(id)
  if (ok) {
    showToast('已删除提醒日志，达标率与统计已实时同步', 'warning')
  }
}

const openConfirmModal = (action: 'clear' | 'reset') => {
  if (confirmSubmitting.value) return
  confirmActionType.value = action
}

const closeConfirmModal = () => {
  if (confirmSubmitting.value) return
  confirmActionType.value = null
}

const handleConfirmAction = async () => {
  if (confirmSubmitting.value || !confirmActionType.value) return
  const action = confirmActionType.value
  confirmSubmitting.value = true
  try {
    if (action === 'clear') {
      const wasDemo = store.isDemoMode.value
      const ok = await store.clearModeDataOnly(store.mode.value)
      if (ok) {
        confirmActionType.value = null
        showToast(
          wasDemo
            ? '已清空演示示例数据（刷新后仍保持空态，正常模式不受影响）'
            : '已清空正常模式记录（演示模式示例数据不受影响）',
          'info'
        )
      }
    } else if (action === 'reset') {
      const ok = await store.resetDemoDataOnly()
      if (ok) {
        confirmActionType.value = null
        showToast(
          '已重置演示示例数据（恢复 10 条会话 / 11 条提醒 / 6 条活动，达标率 66.7%）',
          'success'
        )
      }
    }
  } finally {
    confirmSubmitting.value = false
  }
}

const formatShanghaiDateTime = (iso: string | null) => {
  if (!iso) return '—'
  const datePart = toShanghaiDateKey(iso)
  const shanghaiMs = new Date(iso).getTime() + 8 * 60 * 60 * 1000
  const timePart = new Date(shanghaiMs).toISOString().slice(11, 16)
  return `${datePart} ${timePart}`
}

const getCategoryForActivity = (rec: ActivityRecord) => {
  const ex = store.findExerciseById(rec.exerciseId)
  return CATEGORY_STYLE_META[ex?.category ?? 'cervical']
}
</script>

<template>
  <div class="sw-desk-shell space-y-4 p-4 sm:space-y-5 sm:p-6">
    <!-- Top Header & Quick Actions -->
    <section
      class="sw-desk-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5"
    >
      <div>
        <h1 class="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">活动记录与健康统计看板</h1>
        <p class="mt-0.5 text-xs text-slate-500">
          所有统计均由明细记录实时计算，修改或删除后立即同步更新
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button
          type="button"
          data-testid="btn-manual-add-record"
          class="sw-brand-solid flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-xs transition"
          @click="openAddModal"
        >
          <Plus class="h-3.5 w-3.5" />
          手动补录微运动
        </button>
        <button
          type="button"
          data-testid="btn-clear-current-records"
          class="flex min-h-[44px] items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
          @click="openConfirmModal('clear')"
        >
          <Eraser class="h-3.5 w-3.5" />
          {{ store.isDemoMode.value ? '清空示例数据' : '清空正常记录' }}
        </button>
        <button
          v-if="store.isDemoMode.value"
          type="button"
          data-testid="btn-dashboard-reset-demo"
          class="flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
          @click="openConfirmModal('reset')"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          重置示例数据
        </button>
      </div>
    </section>

    <!-- KPI Cards -->
    <section class="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <div class="sw-desk-card p-4">
        <span class="sw-kpi-pill sw-kpi-pill--brand">整体休息达标率</span>
        <p
          data-testid="kpi-completion-rate"
          class="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums sm:text-3xl"
        >
          {{ store.overallSummary.value.completionRateDisplay }}
        </p>
        <p data-testid="kpi-denominator" class="mt-1 text-[11px] leading-snug text-slate-500">
          {{ store.overallSummary.value.denominatorText }}
        </p>
      </div>

      <div class="sw-desk-card p-4">
        <span class="sw-kpi-pill sw-kpi-pill--focus">累计有效专注</span>
        <p data-testid="kpi-total-focus" class="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums sm:text-3xl">
          {{ formatFocusDurationLabel(store.overallSummary.value.totalFocusSeconds) }}
        </p>
        <p class="mt-1 text-[11px] text-slate-500">
          共 {{ store.overallSummary.value.focusSessionCount }} 次有效会话 · 今日 {{ formatFocusDurationLabel(store.overallSummary.value.todayStats.focusSeconds) }}
        </p>
      </div>

      <div class="sw-desk-card p-4">
        <span class="sw-kpi-pill sw-kpi-pill--move">已完成微运动</span>
        <p data-testid="kpi-completed-count" class="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums sm:text-3xl">
          {{ store.overallSummary.value.completedBreakCount }}
          <span class="text-xs font-medium text-slate-500">次</span>
        </p>
        <p data-testid="kpi-skipped-count" class="mt-1 text-[11px] text-slate-500">
          跳过 {{ store.overallSummary.value.skippedBreakCount }} 次 · 延后 {{ store.overallSummary.value.snoozedBreakCount }} 次
        </p>
      </div>

      <div class="sw-desk-card p-4">
        <span class="sw-kpi-pill sw-kpi-pill--dur">累计微运动时长</span>
        <p class="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums sm:text-3xl">
          {{ store.overallSummary.value.totalExerciseSeconds }}
          <span class="text-xs font-medium text-slate-500">秒</span>
        </p>
        <p class="mt-1 text-[11px] text-slate-500">
          仅计入已确认完成的活动记录
        </p>
      </div>
    </section>

    <!-- ECharts Visualizations -->
    <section class="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
      <div class="sw-desk-card p-4 sm:p-5 lg:col-span-7">
        <div class="mb-3 flex items-center justify-between">
          <div>
            <h2 class="text-sm font-extrabold text-slate-900">近 7 日专注与休息趋势</h2>
            <p class="text-[11px] text-slate-500">柱状为专注分钟数，折线为已完成休息与跳过提醒次数</p>
          </div>
          <BarChart3 class="h-4 w-4 text-emerald-600" />
        </div>
        <EChartBox
          :option="trendOption"
          :empty="!hasTrendData"
          empty-text="近 7 日暂无记录"
          height="270px"
        />
      </div>

      <div class="sw-desk-card p-4 sm:p-5 lg:col-span-5">
        <div class="mb-3">
          <h2 class="text-sm font-extrabold text-slate-900">已完成微运动部位分布</h2>
          <p class="text-[11px] text-slate-500">仅统计已完成微运动，跳过与延后不计入分布</p>
        </div>
        <EChartBox
          :option="distributionOption"
          :empty="!hasCompletedDistribution"
          empty-text="暂无已完成微运动数据"
          height="270px"
        />
      </div>
    </section>

    <!-- Detail Records Tabs -->
    <section class="sw-desk-card p-4 sm:p-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="tab-activities"
            class="rounded-xl border px-3 py-1.5 text-xs font-semibold transition"
            :class="
              activeListTab === 'activities'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="activeListTab = 'activities'"
          >
            微运动记录 ({{ store.activities.value.length }})
          </button>
          <button
            type="button"
            data-testid="tab-sessions"
            class="rounded-xl border px-3 py-1.5 text-xs font-semibold transition"
            :class="
              activeListTab === 'sessions'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="activeListTab = 'sessions'"
          >
            专注会话 ({{ store.sessions.value.length }})
          </button>
          <button
            type="button"
            data-testid="tab-reminders"
            class="rounded-xl border px-3 py-1.5 text-xs font-semibold transition"
            :class="
              activeListTab === 'reminders'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="activeListTab = 'reminders'"
          >
            提醒日志 ({{ store.reminders.value.length }})
          </button>
        </div>
        <p class="text-[11px] text-slate-400">支持编辑与删除纠错，操作后实时刷新上方看板</p>
      </div>

      <!-- Tab 1: Activity Records -->
      <div v-if="activeListTab === 'activities'" class="mt-4">
        <div v-if="store.activities.value.length > 0" class="space-y-2.5">
          <div
            v-for="rec in store.activities.value"
            :key="rec.id"
            data-testid="activity-record-row"
            class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
                >
                  <CheckCircle2 class="h-3 w-3" />
                  已完成
                </span>
                <span
                  class="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                  :class="[getCategoryForActivity(rec).bgClass, getCategoryForActivity(rec).textClass]"
                >
                  {{ getCategoryForActivity(rec).label }}
                </span>
                <span class="text-xs text-slate-400">
                  {{ formatShanghaiDateTime(rec.completedAt ?? rec.createdAt) }}
                </span>
              </div>

              <p class="mt-1.5 text-sm font-semibold text-slate-900">
                {{ rec.exerciseTitle }}
                <span class="ml-1.5 text-xs font-normal text-slate-500">
                  用时 {{ rec.durationSeconds }} 秒
                </span>
              </p>
            </div>

            <div class="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
              <button
                type="button"
                data-testid="btn-edit-record"
                class="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                @click="openEditModal(rec)"
              >
                <Pencil class="h-3.5 w-3.5" />
                编辑
              </button>
              <button
                type="button"
                data-testid="btn-delete-record"
                class="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                @click="handleDeleteActivity(rec)"
              >
                <Trash2 class="h-3.5 w-3.5" />
                删除
              </button>
            </div>
          </div>
        </div>
        <div
          v-else
          data-testid="records-empty-state"
          class="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center"
        >
          <p class="text-sm font-semibold text-slate-700">当前暂无微运动活动记录</p>
          <p class="mt-1 text-xs text-slate-500">
            达标率当前显示为「{{ store.overallSummary.value.completionRateDisplay }}」（{{ store.overallSummary.value.denominatorText }}）
          </p>
          <div class="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              class="sw-brand-solid rounded-xl px-4 py-2 text-xs font-semibold transition"
              @click="openAddModal"
            >
              手动补录一条记录
            </button>
            <button
              v-if="store.isDemoMode.value"
              type="button"
              class="min-h-[44px] rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              @click="openConfirmModal('reset')"
            >
              重置示例数据
            </button>
          </div>
        </div>
      </div>

      <!-- Tab 2: Study Sessions -->
      <div v-else-if="activeListTab === 'sessions'" class="mt-4">
        <div v-if="store.sessions.value.length > 0" class="space-y-2.5">
          <div
            v-for="s in store.sessions.value"
            :key="s.id"
            data-testid="session-row"
            class="flex flex-col justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
          >
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span
                  data-testid="session-ordinal-badge"
                  class="rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  :class="
                    s.status === 'completed'
                      ? 'sw-theme-tint-badge'
                      : 'bg-amber-100 text-amber-800'
                  "
                >
                  专注 #{{ sessionNumbers.get(s.id) ?? '—' }} · {{ SESSION_STATUS_LABELS[s.status] }}
                </span>
                <span class="text-xs text-slate-400">
                  结束时间：{{ formatShanghaiDateTime(s.endedAt ?? s.createdAt) }}
                </span>
              </div>
              <p class="mt-1 text-sm font-medium text-slate-800">
                有效专注 {{ formatFocusDurationLabel(s.elapsedFocusSeconds) }}（{{ s.elapsedFocusSeconds }} 秒）
                <span class="text-xs text-slate-500">
                  / 计划 {{ formatFocusDurationLabel(s.plannedFocusSeconds) }}
                </span>
              </p>
            </div>
            <button
              type="button"
              data-testid="btn-delete-session"
              class="self-end rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:self-center"
              @click="handleDeleteSession(s.id)"
            >
              删除会话
            </button>
          </div>
        </div>
        <div
          v-else
          class="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500"
        >
          当前暂无专注会话记录
        </div>
      </div>

      <!-- Tab 3: Reminder Logs -->
      <div v-else class="mt-4">
        <div v-if="store.reminders.value.length > 0" class="space-y-2.5">
          <div
            v-for="r in store.reminders.value"
            :key="r.id"
            data-testid="reminder-log-row"
            class="flex flex-col justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
          >
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
                  :class="{
                    'bg-emerald-100 text-emerald-800': r.action === 'accept',
                    'bg-slate-200 text-slate-700': r.action === 'skip',
                    'bg-amber-100 text-amber-800': r.action === 'snooze',
                  }"
                >
                  <CheckCircle2 v-if="r.action === 'accept'" class="h-3 w-3" />
                  <SkipForward v-else-if="r.action === 'skip'" class="h-3 w-3" />
                  <Clock3 v-else class="h-3 w-3" />
                  {{ REMINDER_ACTION_LABELS[r.action] }}
                </span>
                <span data-testid="reminder-session-ordinal" class="text-xs text-slate-600">
                  <strong class="sw-theme-accent-text font-bold">
                    专注 #{{ sessionNumbers.get(r.sessionId) ?? '—' }}
                  </strong>
                  · 第 {{ r.attemptNo }} 次提醒
                </span>
                <span class="text-xs text-slate-400">
                  {{ formatShanghaiDateTime(r.triggeredAt) }}
                </span>
              </div>
              <p class="mt-1 text-xs text-slate-500">
                <template v-if="r.action === 'skip'">
                  不生成活动记录，计入跳过次数与达标率分母
                </template>
                <template v-else-if="r.action === 'snooze'">
                  延后提醒，不计入达标率分母
                </template>
                <template v-else>
                  接受提醒并进入微运动引导
                </template>
              </p>
            </div>
            <button
              type="button"
              class="self-end rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:self-center"
              @click="handleDeleteReminder(r.id)"
            >
              删除日志
            </button>
          </div>
        </div>
        <div
          v-else
          class="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-xs text-slate-500"
        >
          当前暂无提醒日志
        </div>
      </div>
    </section>

    <ActivityEditorModal
      :open="editorOpen"
      :editing-record="editingRecord"
      @close="editorOpen = false"
      @saved="(msg) => showToast(msg, 'success')"
    />

    <!-- Two-Step Confirmation Modal for Clear / Reset -->
    <Transition name="fade-slide">
      <div
        v-if="confirmModalMeta"
        data-testid="dashboard-confirm-modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="'dashboard-confirm-title'"
        class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
        @click.self="closeConfirmModal"
      >
        <div
          class="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <div
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                :class="
                  confirmModalMeta.tone === 'danger'
                    ? 'bg-rose-50 text-rose-600'
                    : 'bg-amber-50 text-amber-700'
                "
              >
                <AlertTriangle class="h-5 w-5" />
              </div>
              <h3 id="dashboard-confirm-title" class="text-base font-bold text-slate-900">
                {{ confirmModalMeta.title }}
              </h3>
            </div>
            <button
              type="button"
              :disabled="confirmSubmitting"
              aria-label="关闭确认弹窗"
              class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
              @click="closeConfirmModal"
            >
              <X class="h-5 w-5" />
            </button>
          </div>

          <p class="mt-3 text-sm leading-relaxed text-slate-600">
            {{ confirmModalMeta.description }}
          </p>

          <div class="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              data-testid="confirm-modal-cancel"
              :disabled="confirmSubmitting"
              class="min-h-[44px] min-w-[88px] rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              @click="closeConfirmModal"
            >
              取消
            </button>
            <button
              type="button"
              data-testid="confirm-modal-confirm"
              :disabled="confirmSubmitting"
              class="min-h-[44px] min-w-[104px] rounded-2xl px-5 py-2.5 text-sm font-semibold shadow-xs transition disabled:cursor-not-allowed disabled:opacity-60"
              :class="
                confirmModalMeta.tone === 'danger'
                  ? 'bg-rose-600 text-white hover:bg-rose-700'
                  : 'sw-brand-solid'
              "
              @click="handleConfirmAction"
            >
              {{ confirmSubmitting ? '处理中...' : confirmModalMeta.confirmLabel }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
