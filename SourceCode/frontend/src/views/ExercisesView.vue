<script setup lang="ts">
import ExercisePose from '@/components/ExercisePose.vue'
import { computed, ref } from 'vue'
import { poses } from '@/data/poses'
import { useRouter } from 'vue-router'
import {
  PlayCircle,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  SlidersHorizontal,
  Clock,
  MapPin,
  Shield,
} from 'lucide-vue-next'
import type { ExerciseCategory, ExerciseItem } from '@/types/studywell'
import { EXERCISE_CATEGORY_LABELS } from '@/types/studywell'
import { CATEGORY_STYLE_META, useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'
import ExerciseEditorModal from '@/components/ExerciseEditorModal.vue'

const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

const quietOnly = ref(false)
const activeCategory = ref<'all' | ExerciseCategory>('all')
const managePreviewOpen = ref(false)
const editorOpen = ref(false)
const editingExercise = ref<ExerciseItem | null>(null)

const categoryTabs: { key: 'all' | ExerciseCategory; label: string }[] = [
  { key: 'all', label: '全部动作' },
  { key: 'cervical', label: EXERCISE_CATEGORY_LABELS.cervical },
  { key: 'eye', label: EXERCISE_CATEGORY_LABELS.eye },
  { key: 'shoulder', label: EXERCISE_CATEGORY_LABELS.shoulder },
  { key: 'wrist', label: EXERCISE_CATEGORY_LABELS.wrist },
  { key: 'ankle', label: EXERCISE_CATEGORY_LABELS.ankle },
  { key: 'breathing', label: EXERCISE_CATEGORY_LABELS.breathing },
]

const filteredExercises = computed(() => {
  return store.exercises.value.filter(item =>
    (activeCategory.value === 'all' || item.category === activeCategory.value) &&
    (!quietOnly.value || poses[item.id]?.quiet)
  )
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
</script>

<template>
  <div class="space-y-5">
    <!-- Header & Filter Bar -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 class="text-lg font-bold text-slate-900 sm:text-xl">微运动动作库与跟练指导</h1>
          <p class="mt-0.5 text-xs text-slate-500">
            内置 6 条自习室/宿舍静默微运动动作，点击即可进入倒计时引导并手动确认打卡
          </p>
        </div>

        <button
          v-if="store.backendAvailable.value && store.isAdmin.value"
          type="button"
          data-testid="goto-admin-exercises"
          class="flex items-center gap-1.5 rounded-2xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
          @click="router.push('/admin')"
        >
          <Shield class="h-3.5 w-3.5" />
          前往管理后台维护动作库
        </button>

        <button
          v-else
          type="button"
          data-testid="toggle-manage-preview"
          class="flex items-center gap-1.5 rounded-2xl border px-3.5 py-2 text-xs font-semibold transition"
          :class="
            managePreviewOpen
              ? 'border-amber-400 bg-amber-50 text-amber-900'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          "
          @click="managePreviewOpen = !managePreviewOpen"
        >
          <SlidersHorizontal class="h-3.5 w-3.5" />
          {{ managePreviewOpen ? '收起管理预览' : '管理预览（本地示例）' }}
        </button>
      </div>

      <!-- Management Preview Bar -->
      <div
        v-if="managePreviewOpen"
        data-testid="manage-preview-panel"
        class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3"
      >
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <span class="rounded-full bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white">
              管理预览（本地示例）
            </span>
            <span class="text-xs font-medium text-amber-950">
              本面板所有新增、编辑、删除与恢复按钮均真实生效并即时保存，仅作用于当前浏览器本地
            </span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-add-exercise"
            class="flex items-center gap-1.5 rounded-xl bg-[#2e7d63] px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
            @click="openCreateExercise"
          >
            <Plus class="h-3.5 w-3.5" />
            新增微运动
          </button>
          <button
            type="button"
            data-testid="btn-restore-default-exercises"
            class="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-amber-900 transition hover:bg-amber-100"
            @click="handleRestoreDefaults"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            恢复默认动作库
          </button>
        </div>
      </div>

      <!-- Category Filter Pills -->
      <div class="mt-4 flex flex-wrap gap-2">
        <button
          v-for="tab in categoryTabs"
          :key="tab.key"
          type="button"
          class="rounded-xl border px-3 py-1.5 text-xs font-medium transition"
          :class="
            activeCategory === tab.key
              ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
          "
          @click="activeCategory = tab.key"
        >
          {{ tab.label }}
        </button>
        <button type="button" data-testid="quiet-only" :aria-pressed="quietOnly"
          class="rounded-xl border border-emerald-500 px-3 py-2 text-xs font-semibold"
          :class="quietOnly ? 'bg-[#2e7d63] text-white' : 'text-emerald-800'"
          @click="quietOnly = !quietOnly">{{ quietOnly ? '✓ ' : '' }}安静坐姿</button>
      </div>
    </section>

    <p v-if="quietOnly" class="text-sm text-slate-600">仅显示已标注的无声坐姿动作，排除含轻拍的动作。共 {{ filteredExercises.length }} 项。</p>
    <!-- Exercise Cards Grid -->
    <section
      v-if="filteredExercises.length > 0"
      class="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
    >
      <article
        v-for="item in filteredExercises"
        :key="item.id"
        data-testid="exercise-card"
        class="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:border-emerald-200 hover:shadow-sm"
      >
        <div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span
              class="rounded-full border px-2.5 py-0.5 text-xs font-medium"
              :class="[
                CATEGORY_STYLE_META[item.category].bgClass,
                CATEGORY_STYLE_META[item.category].textClass,
              ]"
            >
              {{ CATEGORY_STYLE_META[item.category].label }}
            </span>
            <span class="flex items-center gap-1 text-xs font-medium text-slate-500">
              <Clock class="h-3.5 w-3.5" />
              <template v-if="store.isDemoMode.value">
                演示 {{ item.demoDurationSeconds }} 秒（原 {{ item.durationSeconds }} 秒）
              </template>
              <template v-else>
                {{ item.durationSeconds }} 秒
              </template>
            </span>
          </div>

          <div class="mt-3 flex items-center gap-2">
            <h2 class="text-base font-bold text-slate-900">{{ item.title }}</h2>
            <span
              v-if="!item.isBuiltIn"
              class="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
            >
              本地新增
            </span>
          </div>

          <ExercisePose :id="item.id" />
          <p class="mt-1 text-xs leading-relaxed text-slate-600">{{ item.benefit }}</p>

          <p class="mt-2.5 flex items-start gap-1.5 rounded-xl bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-500">
            <MapPin class="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" />
            <span>{{ item.sceneTip }}</span>
          </p>

          <ol class="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <li v-for="(step, idx) in item.steps" :key="idx" class="flex gap-1.5">
              <span class="font-semibold text-emerald-700">{{ idx + 1 }}.</span>
              <span>{{ step }}</span>
            </li>
          </ol>
        </div>

        <div class="mt-4 flex items-center gap-2 pt-2">
          <button
            type="button"
            data-testid="btn-start-exercise-card"
            class="flex flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#2e7d63] px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
            :disabled="store.phase.value !== 'idle'"
            @click="store.startQuickExercise(item)"
          >
            <PlayCircle class="h-4 w-4" />
            开始跟练
          </button>

          <template v-if="managePreviewOpen">
            <button
              type="button"
              data-testid="btn-edit-exercise-card"
              class="rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
              aria-label="编辑动作"
              @click="openEditExercise(item)"
            >
              <Pencil class="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="btn-delete-exercise-card"
              class="rounded-2xl border border-slate-200 bg-white p-2.5 text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
              aria-label="删除动作"
              @click="handleDeleteExercise(item)"
            >
              <Trash2 class="h-4 w-4" />
            </button>
          </template>
        </div>
      </article>
    </section>

    <!-- Empty State -->
    <section
      v-else
      class="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center"
    >
      <p class="text-sm font-semibold text-slate-700">当前分类下暂无微运动动作</p>
      <p class="mt-1 text-xs text-slate-500">请切换部位分类或取消安静坐姿筛选</p>
      <div class="mt-4 flex justify-center gap-2">
        <button
          type="button"
          class="rounded-xl bg-[#2e7d63] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          @click="openCreateExercise"
        >
          新增动作
        </button>
        <button
          type="button"
          class="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
          @click="handleRestoreDefaults"
        >
          恢复默认动作库
        </button>
      </div>
    </section>

    <ExerciseEditorModal
      :open="editorOpen"
      :editing-exercise="editingExercise"
      @close="editorOpen = false"
      @saved="(msg) => showToast(msg, 'success')"
    />
  </div>
</template>
