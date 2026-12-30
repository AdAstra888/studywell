<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  Play,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  SlidersHorizontal,
  Shield,
} from 'lucide-vue-next'
import ExercisePose from '@/components/ExercisePose.vue'
import ExercisePracticeStage from '@/components/ExercisePracticeStage.vue'
import ExerciseEditorModal from '@/components/ExerciseEditorModal.vue'
import { getPoseMeta, isQuietExercise } from '@/data/poses'
import type { ExerciseItem } from '@/types/studywell'
import { useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

type FilterMode = 'all' | 'quiet'

const filterMode = ref<FilterMode>('all')
const managePreviewOpen = ref(false)
const editorOpen = ref(false)
const editingExercise = ref<ExerciseItem | null>(null)

const isPracticing = computed(
  () => store.phase.value === 'exercising' && Boolean(store.activeExerciseSession.value)
)

const totalExerciseCount = computed(() => store.exercises.value.length)

const quietExerciseCount = computed(
  () => store.exercises.value.filter((item) => isQuietExercise(item)).length
)

const filteredExercises = computed(() => {
  if (filterMode.value === 'quiet') {
    return store.exercises.value.filter((item) => isQuietExercise(item))
  }
  return store.exercises.value
})

const durationSummaryLabel = computed(() => {
  const list = store.exercises.value
  if (list.length === 0) return ''
  const durations = list.map((item) =>
    store.isDemoMode.value ? item.demoDurationSeconds : item.durationSeconds
  )
  const minSec = Math.min(...durations)
  const maxSec = Math.max(...durations)
  if (store.isDemoMode.value) {
    return minSec === maxSec ? `演示 ${minSec} 秒` : `演示 ${minSec}–${maxSec} 秒`
  }
  return minSec === maxSec ? `时长 ${minSec} 秒` : `时长 ${minSec}–${maxSec} 秒`
})

const recommendedExerciseId = computed(() => {
  const list = filteredExercises.value
  if (list.length === 0) return ''
  return list[0].id
})

const openCreateExercise = () => {
  editingExercise.value = null
  editorOpen.value = true
}

const openEditExercise = (item: ExerciseItem) => {
  editingExercise.value = item
  editorOpen.value = true
}

const handleDeleteExercise = (item: ExerciseItem) => {
  store.deleteLocalPreviewExercise(item.id)
  showToast(`已从本地动作库预览移除「${item.title}」（可随时恢复默认动作库）`, 'warning')
}

const handleRestoreDefaults = () => {
  store.restoreDefaultExercises()
  showToast('已恢复 6 条默认内置微运动动作库', 'success')
}

const handleStartPractice = (item: ExerciseItem) => {
  if (store.phase.value !== 'idle') {
    showToast('当前有进行中的计时或提醒，请先处理后再开始微运动跟练', 'info')
    return
  }
  store.startQuickExercise(item)
}
</script>

<template>
  <section
    data-testid="micro-desk-canvas"
    class="micro-desk-canvas"
    :class="isPracticing ? 'is-practice-calm px-4 py-4 sm:px-7 sm:py-6' : 'px-5 py-5 sm:px-8 sm:py-7'"
  >
    <!-- Warm dotted desk paper layer (fades out cleanly in calm practice mode) -->
    <div
      data-testid="micro-desk-dots"
      class="home-desk-dots"
      :class="{ 'is-calm-hidden': isPracticing }"
      aria-hidden="true"
    ></div>

    <!-- A-Edition Calm Centered Large-Graphic Practice Stage -->
    <ExercisePracticeStage v-if="isPracticing" />

    <!-- A-Edition Six-Card Sticker Grid Selection View -->
    <div v-else class="relative z-10 space-y-4">
      <!-- Header: Lightweight Category + Real Duration + Subtle Posture -->
      <header class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-2.5">
          <h1 class="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
            微运动动作库
          </h1>
          <span
            v-if="durationSummaryLabel"
            data-testid="micro-duration-range"
            class="micro-soft-chip"
          >
            {{ durationSummaryLabel }}
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <!-- Strictly Mutually Exclusive Radio Filter -->
          <div
            role="radiogroup"
            aria-label="动作静默筛选"
            data-testid="micro-filter-radiogroup"
            class="micro-filter-group flex items-center gap-1.5"
          >
            <button
              type="button"
              role="radio"
              data-testid="filter-all"
              :aria-checked="filterMode === 'all'"
              class="micro-filter-pill"
              :class="{ 'is-active': filterMode === 'all' }"
              @click="filterMode = 'all'"
            >
              全部 ({{ totalExerciseCount }})
            </button>
            <button
              type="button"
              role="radio"
              data-testid="filter-quiet"
              :aria-checked="filterMode === 'quiet'"
              class="micro-filter-pill"
              :class="{ 'is-active': filterMode === 'quiet' }"
              @click="filterMode = 'quiet'"
            >
              仅看安静坐姿 ({{ quietExerciseCount }})
            </button>
          </div>

          <button
            v-if="store.backendAvailable.value && store.isAdmin.value"
            type="button"
            data-testid="goto-admin-exercises"
            class="micro-pill-btn micro-pill-btn--tinted inline-flex items-center gap-1.5 px-3 text-xs font-bold"
            @click="router.push('/admin')"
          >
            <Shield class="h-3.5 w-3.5 shrink-0" />
            <span>管理后台</span>
          </button>

          <button
            v-else
            type="button"
            data-testid="toggle-manage-preview"
            class="micro-pill-btn micro-pill-btn--outline inline-flex items-center gap-1.5 px-3 text-xs font-bold"
            :class="{ 'is-active-manage': managePreviewOpen }"
            @click="managePreviewOpen = !managePreviewOpen"
          >
            <SlidersHorizontal class="h-3.5 w-3.5 shrink-0" />
            <span>{{ managePreviewOpen ? '收起管理' : '管理预览' }}</span>
          </button>
        </div>
      </header>

      <!-- Management Preview Panel (preserved intact for local CRUD preview) -->
      <div
        v-if="managePreviewOpen"
        data-testid="manage-preview-panel"
        class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-white">
              管理预览（本地示例）
            </span>
            <span class="text-xs font-medium text-amber-950">
              新增、编辑、删除与恢复仅作用于当前浏览器本地预览
            </span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-add-exercise"
            class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#2e7d63] px-4 text-xs font-bold text-white transition hover:bg-emerald-800"
            @click="openCreateExercise"
          >
            <Plus class="h-3.5 w-3.5" />
            <span>新增微运动</span>
          </button>
          <button
            type="button"
            data-testid="btn-restore-default-exercises"
            class="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-amber-300 bg-white px-4 text-xs font-bold text-amber-900 transition hover:bg-amber-100"
            @click="handleRestoreDefaults"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            <span>恢复默认动作库</span>
          </button>
        </div>
      </div>

      <!-- Quiet Filter Subtle Status Line -->
      <p
        v-if="filterMode === 'quiet'"
        data-testid="quiet-filter-hint"
        class="text-xs font-medium text-slate-600"
      >
        当前仅显示安静坐姿动作（共 {{ filteredExercises.length }} 项），已排除含轻度展臂与轻拍的肩背拉伸。
      </p>

      <!-- Six-Card Sticker Grid (generous dotted whitespace between cards) -->
      <div
        v-if="filteredExercises.length > 0"
        data-testid="micro-cards-grid"
        class="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6"
      >
        <article
          v-for="item in filteredExercises"
          :key="item.id"
          role="button"
          tabindex="0"
          data-testid="exercise-card"
          :data-exercise-id="item.id"
          :data-quiet="isQuietExercise(item) ? 'true' : 'false'"
          :aria-disabled="store.phase.value !== 'idle'"
          :aria-label="`开始跟练：${item.title}`"
          class="micro-sticker-card"
          :class="{
            'is-featured': item.id === recommendedExerciseId,
            'is-disabled': store.phase.value !== 'idle',
          }"
          @click="handleStartPractice(item)"
          @keydown.enter.prevent="handleStartPractice(item)"
          @keydown.space.prevent="handleStartPractice(item)"
        >
          <!-- Lightweight Borderless Top Row: Pastel Category + Clean Duration | Subtle Posture -->
          <div class="flex items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              <span
                class="micro-cat-pill"
                :class="`micro-cat-pill--${item.category}`"
              >
                {{ getPoseMeta(item).shortCategoryLabel }}
              </span>
              <span
                data-testid="card-duration-pill"
                class="micro-dur-text"
              >
                <template v-if="store.isDemoMode.value">
                  演示 {{ item.demoDurationSeconds }}秒 · 原{{ item.durationSeconds }}秒
                </template>
                <template v-else>
                  {{ item.durationSeconds }}秒
                </template>
              </span>
            </div>

            <span
              class="micro-posture-tag inline-flex shrink-0"
              :class="{ 'is-expand': !isQuietExercise(item) }"
            >
              {{ getPoseMeta(item).postureBadge }}
            </span>
          </div>

          <!-- Centered Original Hand-Drawn Die-Cut Sticker (Enlarged over dotted paper) -->
          <div class="my-3.5 flex flex-1 items-center justify-center">
            <ExercisePose :id="item.id" :category="item.category" variant="card" />
          </div>

          <!-- Title & Concise Cue -->
          <div class="text-center">
            <div class="flex items-center justify-center gap-1.5">
              <h2 class="text-base font-extrabold tracking-tight text-slate-900">
                {{ item.title }}
              </h2>
              <span
                v-if="!item.isBuiltIn"
                class="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900"
              >
                本地新增
              </span>
            </div>
            <p class="mt-1 line-clamp-2 text-xs leading-relaxed font-medium text-slate-600">
              {{ getPoseMeta(item).cardCue }}
            </p>
          </div>

          <!-- Featured Card Primary CTA + Optional Management Preview Controls (Other 5 cards stay clean & whole-card clickable) -->
          <div
            v-if="item.id === recommendedExerciseId || managePreviewOpen"
            class="mt-4 flex items-center justify-center gap-2"
          >
            <button
              v-if="item.id === recommendedExerciseId"
              type="button"
              data-testid="btn-start-exercise-card"
              :data-exercise-id="item.id"
              :disabled="store.phase.value !== 'idle'"
              class="micro-card-cta is-primary inline-flex items-center justify-center gap-1.5"
              @click.stop="handleStartPractice(item)"
            >
              <Play class="h-3.5 w-3.5 shrink-0 fill-current" />
              <span>开始跟练</span>
            </button>

            <template v-if="managePreviewOpen">
              <button
                type="button"
                data-testid="btn-edit-exercise-card"
                class="micro-icon-btn"
                aria-label="编辑动作"
                @click.stop="openEditExercise(item)"
              >
                <Pencil class="h-4 w-4" />
              </button>
              <button
                type="button"
                data-testid="btn-delete-exercise-card"
                class="micro-icon-btn micro-icon-btn--danger"
                aria-label="删除动作"
                @click.stop="handleDeleteExercise(item)"
              >
                <Trash2 class="h-4 w-4" />
              </button>
            </template>
          </div>
        </article>
      </div>

      <!-- Empty State -->
      <div
        v-else
        class="rounded-3xl border-2 border-dashed border-slate-300 bg-white p-10 text-center"
      >
        <p class="text-sm font-bold text-slate-800">当前筛选下暂无微运动动作</p>
        <p class="mt-1 text-xs text-slate-600">可切换至「全部」或恢复默认内置动作库</p>
        <div class="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            class="micro-pill-btn micro-pill-btn--tinted px-4 text-xs font-bold"
            @click="filterMode = 'all'"
          >
            查看全部动作
          </button>
          <button
            type="button"
            class="micro-pill-btn micro-pill-btn--outline px-4 text-xs font-bold"
            @click="handleRestoreDefaults"
          >
            恢复默认动作库
          </button>
        </div>
      </div>
    </div>

    <ExerciseEditorModal
      :open="editorOpen"
      :editing-exercise="editingExercise"
      @close="editorOpen = false"
      @saved="(msg) => showToast(msg, 'success')"
    />
  </section>
</template>
