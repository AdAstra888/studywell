<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ListChecks,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-vue-next'
import ExercisePose from '@/components/ExercisePose.vue'
import { getPoseMeta } from '@/data/poses'
import {
  buildAllocatedExerciseSteps,
  getActiveStepIndex,
  type AllocatedExerciseStep,
} from '@/utils/exerciseSteps'
import { formatSecondsClock, useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const store = useStudyWellStore()
const { showToast } = useToast()

const isConfirming = ref(false)
const reviewStepIndex = ref<number | null>(null)
const reviewDrawerOpen = ref(false)

const session = computed(() => store.activeExerciseSession.value)

watch(
  () => session.value?.actionKey,
  () => {
    isConfirming.value = false
    reviewStepIndex.value = null
    reviewDrawerOpen.value = false
  }
)

const poseMeta = computed(() =>
  session.value ? getPoseMeta(session.value.exercise) : null
)

const allocatedSteps = computed<AllocatedExerciseStep[]>(() => {
  if (!session.value) return []
  return buildAllocatedExerciseSteps(
    session.value.exercise,
    session.value.totalSeconds,
    store.isDemoMode.value
  )
})

const countdownDone = computed(() =>
  session.value ? session.value.remainingSeconds === 0 : false
)

const activeStepIndex = computed(() => {
  if (!session.value) return 0
  return getActiveStepIndex(
    allocatedSteps.value,
    session.value.totalSeconds,
    session.value.remainingSeconds
  )
})

const displayedStepIndex = computed(() => {
  const maxIdx = Math.max(0, allocatedSteps.value.length - 1)
  if (reviewStepIndex.value !== null) {
    return Math.min(maxIdx, Math.max(0, reviewStepIndex.value))
  }
  return Math.min(maxIdx, Math.max(0, activeStepIndex.value))
})

const displayedStep = computed<AllocatedExerciseStep | null>(
  () => allocatedSteps.value[displayedStepIndex.value] ?? null
)

const isReviewingOtherStep = computed(
  () => reviewStepIndex.value !== null && reviewStepIndex.value !== activeStepIndex.value
)

const progressPercent = computed(() => {
  if (!session.value || session.value.totalSeconds <= 0) return 0
  const done = session.value.totalSeconds - session.value.remainingSeconds
  return Math.min(100, Math.max(0, Math.round((done / session.value.totalSeconds) * 100)))
})

const stepState = (idx: number): 'done' | 'active' | 'upcoming' => {
  if (countdownDone.value) return 'done'
  if (idx < activeStepIndex.value) return 'done'
  if (idx === activeStepIndex.value) return 'active'
  return 'upcoming'
}

const statusBadgeText = computed(() => {
  if (!session.value) return ''
  const total = allocatedSteps.value.length
  const stepDur = displayedStep.value ? `${displayedStep.value.durationSeconds}秒` : ''
  if (countdownDone.value) return '倒计时归零 · 请确认打卡'
  if (session.value.paused) {
    if (isReviewingOtherStep.value && reviewStepIndex.value !== null) {
      return `已暂停 · 回看第 ${reviewStepIndex.value + 1}/${total} 步（${stepDur}）`
    }
    return `已暂停 · 第 ${activeStepIndex.value + 1}/${total} 步`
  }
  if (isReviewingOtherStep.value && reviewStepIndex.value !== null) {
    return `回看第 ${reviewStepIndex.value + 1}/${total} 步（${stepDur}）`
  }
  return `第 ${activeStepIndex.value + 1}/${total} 步 · 本步 ${stepDur}`
})

const handleSelectStepForReview = (idx: number) => {
  if (idx === activeStepIndex.value && !reviewDrawerOpen.value) {
    reviewStepIndex.value = null
    return
  }
  reviewStepIndex.value = idx
}

const handleReviewPrevStep = () => {
  const current = reviewStepIndex.value ?? activeStepIndex.value
  if (current > 0) {
    reviewStepIndex.value = current - 1
  } else {
    reviewStepIndex.value = 0
    reviewDrawerOpen.value = true
  }
}

const handleReturnLiveStep = () => {
  reviewStepIndex.value = null
}

const handleToggleReviewDrawer = () => {
  reviewDrawerOpen.value = !reviewDrawerOpen.value
}

const handleSelectStepFromDrawer = (idx: number) => {
  reviewStepIndex.value = idx
  reviewDrawerOpen.value = false
}

const handleTogglePause = () => {
  if (!session.value) return
  const wasPaused = session.value.paused
  store.togglePauseExercise()
  if (wasPaused) {
    // Automatically sync illustration & cue back to live step when resuming
    reviewStepIndex.value = null
    reviewDrawerOpen.value = false
  }
}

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

const handleExitPractice = () => {
  store.cancelExerciseWithoutLogging()
  showToast('已退出微运动跟练（未生成完成记录）', 'info')
}
</script>

<template>
  <div
    v-if="session && poseMeta"
    data-testid="exercise-guide-modal"
    class="micro-practice-stage relative z-10 flex flex-col"
    :data-exercise-id="session.exercise.id"
    :data-paused="session.paused ? 'true' : 'false'"
    :data-done="countdownDone ? 'true' : 'false'"
    :data-demo="store.isDemoMode.value ? 'true' : 'false'"
    :data-reviewing="isReviewingOtherStep ? 'true' : 'false'"
  >
    <!-- Serene Top Practice Bar: Light Exit | Lightweight Exercise Title + Soft Meta | Step Pills (desktop) -->
    <div class="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
      <div class="flex min-w-0 items-center gap-2.5 sm:gap-3">
        <button
          type="button"
          data-testid="btn-exit-practice"
          class="micro-pill-btn micro-pill-btn--ghost inline-flex shrink-0 items-center gap-1.5 px-3.5 text-xs font-bold sm:px-4 sm:text-sm"
          @click="handleExitPractice"
        >
          <ArrowLeft class="h-4 w-4 shrink-0" />
          <span>退出跟练</span>
        </button>

        <div class="flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
          <h2
            data-testid="practice-exercise-title"
            class="truncate text-base font-extrabold tracking-tight text-slate-900 sm:text-lg"
          >
            {{ session.exercise.title }}
          </h2>
          <span
            class="micro-cat-pill"
            :class="`micro-cat-pill--${session.exercise.category}`"
          >
            {{ poseMeta.shortCategoryLabel }}
          </span>
          <span
            data-testid="practice-total-duration"
            class="micro-dur-text"
          >
            <template v-if="store.isDemoMode.value">
              演示 {{ session.totalSeconds }}秒<span class="hidden sm:inline"> · 原{{ session.exercise.durationSeconds }}秒</span>
            </template>
            <template v-else>
              {{ session.totalSeconds }}秒
            </template>
          </span>
        </div>
      </div>

      <!-- Desktop Step Strip (all steps with real per-step durations & active highlight) -->
      <nav
        aria-label="动作步骤进度"
        data-testid="practice-step-bar-desktop"
        class="hidden flex-wrap items-center justify-end gap-1.5 lg:flex"
      >
        <button
          v-for="step in allocatedSteps"
          :key="step.index"
          type="button"
          data-testid="practice-step-pill"
          :data-step-index="step.index"
          :data-step-duration="step.durationSeconds"
          :data-step-state="stepState(step.index)"
          :aria-current="stepState(step.index) === 'active' ? 'step' : undefined"
          class="micro-step-pill"
          :class="[
            `is-${stepState(step.index)}`,
            { 'is-reviewing': reviewStepIndex === step.index && isReviewingOtherStep },
          ]"
          @click="handleSelectStepForReview(step.index)"
        >
          <span>{{ step.index + 1 }}. {{ step.shortTitle }}</span>
          <span class="micro-step-dur">{{ step.durationSeconds }}秒</span>
          <Check v-if="stepState(step.index) === 'done'" class="h-3.5 w-3.5 shrink-0" />
        </button>
      </nav>
    </div>

    <!-- Two-Column Wrapping Step Grid for Mobile & Tablet (<1024px) — 100% visible, zero truncation -->
    <nav
      aria-label="动作步骤进度"
      data-testid="practice-step-bar-compact"
      class="micro-step-grid mt-1.5 lg:hidden"
    >
      <button
        v-for="step in allocatedSteps"
        :key="step.index"
        type="button"
        data-testid="practice-step-pill-compact"
        :data-step-index="step.index"
        :data-step-duration="step.durationSeconds"
        :data-step-state="stepState(step.index)"
        :aria-current="stepState(step.index) === 'active' ? 'step' : undefined"
        class="micro-step-pill micro-step-pill--grid"
        :class="[
          `is-${stepState(step.index)}`,
          {
            'is-reviewing': reviewStepIndex === step.index && isReviewingOtherStep,
            'micro-step-pill--span2': allocatedSteps.length === 3 && step.index === 2,
          },
        ]"
        @click="handleSelectStepForReview(step.index)"
      >
        <span class="micro-step-title">{{ step.index + 1 }}. {{ step.shortTitle }}</span>
        <span class="inline-flex shrink-0 items-center gap-0.5">
          <span class="micro-step-dur">{{ step.durationSeconds }}秒</span>
          <Check v-if="stepState(step.index) === 'done'" class="h-3 w-3 shrink-0" />
        </span>
      </button>
    </nav>

    <!-- Demo Mode Lightweight Preview Notice (clearly distinguishes 5s demo preview vs normal standard set duration) -->
    <div
      v-if="store.isDemoMode.value"
      class="mt-1.5 flex justify-center sm:mt-2"
    >
      <p
        data-testid="practice-demo-preview-banner"
        class="micro-demo-preview-pill"
      >
        <span class="hidden sm:inline">
          演示缩时预览（共 {{ session.totalSeconds }} 秒，正常模式按整组 {{ session.exercise.durationSeconds }} 秒标准执行）
        </span>
        <span class="sm:hidden">
          演示缩时预览（共 {{ session.totalSeconds }} 秒 · 正常整组 {{ session.exercise.durationSeconds }} 秒）
        </span>
      </p>
    </div>

    <!-- Centered Serene Hero: Hand-Drawn Sticker + Large Clock + Single Merged Status + Borderless Cue -->
    <div class="mt-1.5 flex flex-1 flex-col items-center justify-center sm:mt-4">
      <ExercisePose
        :id="session.exercise.id"
        :category="session.exercise.category"
        :step-index="displayedStepIndex"
        :step-duration-seconds="displayedStep?.durationSeconds"
        :is-demo-mode="store.isDemoMode.value"
        variant="practice"
      />

      <!-- Prominent Tabular Clock + Single Merged Soft Status Pill -->
      <div class="mt-2 flex flex-wrap items-center justify-center gap-2.5 sm:mt-4 sm:gap-3.5">
        <p
          data-testid="exercise-countdown-clock"
          class="font-mono text-[38px] leading-none font-extrabold tracking-tight text-slate-900 tabular-nums sm:text-[54px]"
        >
          {{ formatSecondsClock(session.remainingSeconds) }}
        </p>

        <span
          data-testid="practice-status-badge"
          class="micro-status-pill"
          :class="{
            'is-paused': session.paused && !countdownDone,
            'is-done': countdownDone,
            'is-review': isReviewingOtherStep && !session.paused && !countdownDone,
          }"
        >
          {{ statusBadgeText }}
        </span>
      </div>

      <!-- Whisper-Thin Synced Progress Track -->
      <div class="mt-2 h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-slate-200/75 sm:mt-3">
        <div
          data-testid="practice-progress-bar"
          class="h-full rounded-full transition-[width] duration-300"
          style="background-color: var(--brand);"
          :style="{ width: `${progressPercent}%` }"
        ></div>
      </div>

      <!-- Borderless Serene Centered Step Instruction (zero heavy card box) -->
      <div
        v-if="displayedStep"
        data-testid="practice-step-cue"
        :data-displayed-step-index="displayedStep.index"
        class="micro-cue-clean mt-2 flex w-full max-w-lg flex-col items-center px-3 py-1 text-center sm:mt-3.5"
      >
        <p class="text-[13px] leading-relaxed font-semibold text-slate-800 sm:text-[15px]">
          {{ displayedStep.text }}
        </p>
        <button
          v-if="isReviewingOtherStep"
          type="button"
          data-testid="btn-return-live-step"
          class="micro-return-live-btn mt-1.5"
          @click="handleReturnLiveStep"
        >
          回到当前步
        </button>
      </div>
    </div>

    <!-- Primary Practice Controls Row: Exact Home Focus Pause/Primary CTA + Light Secondary Pills -->
    <div
      data-testid="practice-controls-row"
      class="mt-2.5 flex flex-wrap items-center justify-center gap-2 sm:mt-5 sm:gap-3"
    >
      <template v-if="!countdownDone">
        <button
          type="button"
          data-testid="btn-review-prev-step"
          class="micro-pill-btn micro-pill-btn--ghost inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold sm:min-w-[128px] sm:px-4 sm:text-sm"
          @click="handleReviewPrevStep"
        >
          <RotateCcw class="h-4 w-4 shrink-0" />
          <span>回看上一步</span>
        </button>

        <button
          type="button"
          data-testid="btn-toggle-pause-exercise"
          class="inline-flex min-w-[132px] items-center justify-center gap-1.5 px-5 text-sm font-extrabold sm:min-w-[168px] sm:px-7 sm:text-base"
          :class="session.paused ? 'home-cta-primary' : 'home-cta-pause'"
          @click="handleTogglePause"
        >
          <Play v-if="session.paused" class="h-4 w-4 shrink-0 fill-current" />
          <Pause v-else class="h-4 w-4 shrink-0" />
          <span>{{ session.paused ? '继续跟练' : '暂停跟练' }}</span>
        </button>

        <button
          type="button"
          data-testid="btn-open-step-review"
          :aria-expanded="reviewDrawerOpen"
          class="micro-pill-btn micro-pill-btn--ghost inline-flex items-center justify-center gap-1.5 px-3 text-xs font-bold sm:min-w-[128px] sm:px-4 sm:text-sm"
          @click="handleToggleReviewDrawer"
        >
          <ListChecks class="h-4 w-4 shrink-0" />
          <span>步骤回看</span>
        </button>
      </template>

      <template v-else>
        <button
          type="button"
          data-testid="confirm-complete-exercise"
          :disabled="isConfirming || session.confirmed"
          class="home-cta-primary inline-flex min-w-[228px] flex-1 items-center justify-center gap-2 px-5 text-sm font-extrabold sm:max-w-md sm:text-base"
          @click="handleConfirmComplete"
        >
          <CheckCircle2 class="h-4 w-4 shrink-0" />
          <span v-if="isConfirming || session.confirmed">已确认完成（防重复记账）</span>
          <span v-else>已完成本次跟练，确认打卡</span>
        </button>

        <button
          type="button"
          data-testid="btn-open-step-review"
          :aria-expanded="reviewDrawerOpen"
          class="micro-pill-btn micro-pill-btn--ghost inline-flex items-center justify-center gap-1.5 px-4 text-xs font-bold sm:text-sm"
          @click="handleToggleReviewDrawer"
        >
          <ListChecks class="h-4 w-4 shrink-0" />
          <span>步骤回看</span>
        </button>
      </template>
    </div>

    <p
      v-if="countdownDone"
      class="mt-2 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600"
    >
      <ShieldCheck class="h-3.5 w-3.5 shrink-0 text-emerald-700" />
      <span>倒计时已归零，需手动确认才会记入统计；重复点击仅记 1 次</span>
    </p>

    <!-- Full Step Review Overlay Panel (accessible in both running & paused states) -->
    <Transition name="fade-slide">
      <div
        v-if="reviewDrawerOpen"
        data-testid="step-review-panel"
        role="dialog"
        aria-label="动作步骤回看"
        class="micro-review-overlay"
      >
        <div class="micro-review-card">
          <div class="flex items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
            <div>
              <h3 class="text-sm font-extrabold text-slate-900 sm:text-base">
                {{ session.exercise.title }} · 全部步骤回看
              </h3>
              <p class="mt-0.5 text-xs text-slate-600">
                共 {{ allocatedSteps.length }} 步 · 总计 {{ session.totalSeconds }} 秒（点击任意步骤可切换图示说明，不影响倒计时）
              </p>
            </div>
            <button
              type="button"
              data-testid="btn-close-step-review"
              aria-label="关闭步骤回看"
              class="micro-pill-btn micro-pill-btn--outline inline-flex items-center justify-center px-3 text-xs font-bold"
              @click="reviewDrawerOpen = false"
            >
              <X class="h-4 w-4" />
              <span class="ml-1">关闭</span>
            </button>
          </div>

          <ol class="mt-3 max-h-[52vh] space-y-2 overflow-y-auto pr-1">
            <li v-for="step in allocatedSteps" :key="step.index">
              <button
                type="button"
                data-testid="review-step-item"
                :data-step-index="step.index"
                class="micro-review-item w-full text-left"
                :class="{
                  'is-current': stepState(step.index) === 'active',
                  'is-selected': displayedStepIndex === step.index,
                }"
                @click="handleSelectStepFromDrawer(step.index)"
              >
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <span class="text-xs font-extrabold text-slate-900 sm:text-sm">
                    {{ step.index + 1 }}. {{ step.shortTitle }}
                  </span>
                  <div class="flex items-center gap-1.5">
                    <span class="micro-meta-pill">{{ step.durationSeconds }}秒</span>
                    <span
                      v-if="stepState(step.index) === 'active'"
                      class="rounded-full px-2 py-0.5 text-[11px] font-bold"
                      style="background-color: var(--brand); color: var(--brand-fg);"
                    >
                      当前步
                    </span>
                    <span
                      v-else-if="stepState(step.index) === 'done'"
                      class="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900"
                    >
                      已完成 ✓
                    </span>
                    <span
                      v-else
                      class="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700"
                    >
                      待进行
                    </span>
                  </div>
                </div>
                <p class="mt-1.5 text-xs leading-relaxed text-slate-700">
                  {{ step.text }}
                </p>
              </button>
            </li>
          </ol>

          <div class="mt-3 rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
            <p><strong class="font-bold text-slate-900">场景提示：</strong>{{ session.exercise.sceneTip }}</p>
            <p class="mt-1"><strong class="font-bold text-slate-900">舒缓作用：</strong>{{ session.exercise.benefit }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
