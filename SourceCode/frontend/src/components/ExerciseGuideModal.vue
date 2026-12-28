<script setup lang="ts">
import ExercisePose from '@/components/ExercisePose.vue'
import { computed, ref, watch } from 'vue'
import { CheckCircle2, Pause, Play, X, Sparkles, ShieldCheck, Hourglass } from 'lucide-vue-next'
import {
  CATEGORY_STYLE_META,
  formatSecondsClock,
  useStudyWellStore,
} from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const store = useStudyWellStore()
const { showToast } = useToast()

const isConfirming = ref(false)

const session = computed(() => store.activeExerciseSession.value)

watch(
  () => session.value?.actionKey,
  () => {
    isConfirming.value = false
  }
)

const progressPercent = computed(() => {
  if (!session.value || session.value.totalSeconds <= 0) return 0
  const done = session.value.totalSeconds - session.value.remainingSeconds
  return Math.min(100, Math.max(0, Math.round((done / session.value.totalSeconds) * 100)))
})

const countdownDone = computed(() => (session.value ? session.value.remainingSeconds === 0 : false))

const handleConfirmComplete = async () => {
  if (isConfirming.value || !session.value || session.value.confirmed || !countdownDone.value) {
    return
  }
  isConfirming.value = true
  try {
    const res = await store.confirmCompleteExercise()
    if (res.committed) {
      showToast(`已完成「${res.record?.exerciseTitle}」，活动记录与看板已实时更新！`, 'success')
    } else if (res.reason === 'error') {
      isConfirming.value = false
    }
  } catch {
    isConfirming.value = false
  }
}

const handleCancel = () => {
  store.cancelExerciseWithoutLogging()
  showToast('已退出微运动引导（未生成完成记录）', 'info')
}
</script>

<template>
  <Transition name="fade-slide">
    <div
      v-if="store.phase.value === 'exercising' && session"
      data-testid="exercise-guide-modal"
      class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div
        class="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="flex flex-wrap items-center gap-1.5">
              <span
                class="rounded-full border px-2.5 py-0.5 text-xs font-medium"
                :class="[
                  CATEGORY_STYLE_META[session.exercise.category].bgClass,
                  CATEGORY_STYLE_META[session.exercise.category].textClass,
                ]"
              >
                {{ CATEGORY_STYLE_META[session.exercise.category].label }}
              </span>
              <span
                v-if="store.isDemoMode.value"
                class="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800"
              >
                演示加速 {{ session.totalSeconds }} 秒（原 {{ session.exercise.durationSeconds }} 秒）
              </span>
              <span v-else class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-600">
                标准时长 {{ session.exercise.durationSeconds }} 秒
              </span>
            </div>
            <h2 class="mt-2 text-xl font-bold text-slate-900">{{ session.exercise.title }}</h2>
            <p class="mt-1 text-xs text-slate-500">{{ session.exercise.benefit }}</p>
          </div>
          <button
            type="button"
            class="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            aria-label="退出微运动引导"
            @click="handleCancel"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <ExercisePose :id="session.exercise.id" />
        <!-- Countdown Card -->
        <div class="mt-4 rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
          <div class="flex items-center justify-between gap-3">
            <div>
              <p class="text-xs font-medium text-emerald-800">
                {{
                  countdownDone
                    ? '跟练倒计时已归零，请点击下方按钮手动确认完成'
                    : session.paused ? '已暂停，点击继续后恢复计时'
                    : store.isDemoMode.value ? '仅演示流程，无需在加速时间内做完动作' : '请按下方动作要点跟练'
                }}
              </p>
              <p
                data-testid="exercise-countdown-clock"
                class="mt-1 font-mono text-3xl font-bold tracking-tight text-emerald-900"
              >
                {{ formatSecondsClock(session.remainingSeconds) }}
              </p>
            </div>
            <button
              v-if="!countdownDone"
              type="button"
              class="flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-200 bg-white px-3 py-2 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50"
              @click="store.togglePauseExercise()"
            >
              <Play v-if="session.paused" class="h-3.5 w-3.5" />
              <Pause v-else class="h-3.5 w-3.5" />
              {{ session.paused ? '继续倒计时' : '暂停跟练' }}
            </button>
            <div
              v-else
              class="flex items-center gap-1 rounded-xl bg-emerald-600/10 px-3 py-1.5 text-xs font-semibold text-emerald-800"
            >
              <Sparkles class="h-3.5 w-3.5" />
              可确认完成
            </div>
          </div>
          <div class="mt-3 h-2 w-full overflow-hidden rounded-full bg-emerald-200/70">
            <div
              class="h-full rounded-full bg-[#2e7d63] transition-all duration-300"
              :style="{ width: `${progressPercent}%` }"
            ></div>
          </div>
        </div>

        <!-- Scene Tip & Steps -->
        <p class="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          场景提示：{{ session.exercise.sceneTip }}
        </p>

        <div class="mt-3.5">
          <h3 class="text-xs font-semibold tracking-wide text-slate-500">动作步骤要点</h3>
          <ol class="mt-2 space-y-2">
            <li
              v-for="(step, idx) in session.exercise.steps"
              :key="idx"
              class="flex items-start gap-2.5 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700"
            >
              <span
                class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700"
              >
                {{ idx + 1 }}
              </span>
              <span class="leading-relaxed">{{ step }}</span>
            </li>
          </ol>
        </div>

        <!-- Confirm / Cancel Buttons -->
        <div class="mt-5 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            data-testid="confirm-complete-exercise"
            :disabled="!countdownDone || isConfirming || session.confirmed"
            class="flex flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-sm transition active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            :class="countdownDone ? 'bg-[#2e7d63] hover:bg-emerald-800' : ''"
            @click="handleConfirmComplete"
          >
            <Hourglass v-if="!countdownDone" class="h-4 w-4" />
            <CheckCircle2 v-else class="h-4 w-4" />
            <template v-if="!countdownDone">
              倒计时进行中（还剩 {{ session.remainingSeconds }} 秒）
            </template>
            <template v-else-if="isConfirming || session.confirmed">
              已确认完成（防重复记账）
            </template>
            <template v-else>
              手动确认完成并记入统计
            </template>
          </button>
          <button
            type="button"
            class="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50"
            @click="handleCancel"
          >
            取消（不记录）
          </button>
        </div>

        <p class="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck class="h-3.5 w-3.5 text-emerald-600" />
          每次提醒仅计入一次打卡，重复点击不会重复统计
        </p>
      </div>
    </div>
  </Transition>
</template>
