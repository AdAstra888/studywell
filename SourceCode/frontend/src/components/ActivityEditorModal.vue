<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { X } from 'lucide-vue-next'
import type { ActivityRecord } from '@/types/studywell'
import {
  CATEGORY_STYLE_META,
  toShanghaiDateKey,
  useStudyWellStore,
} from '@/store/studywellStore'
import { SERVICE_UNAVAILABLE_MESSAGE } from '@/api/client'

const props = defineProps<{
  open: boolean
  editingRecord: ActivityRecord | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', message: string): void
}>()

const store = useStudyWellStore()
const submitting = ref(false)
const submitError = ref('')

const form = reactive({
  exerciseId: '',
  exerciseTitle: '',
  durationSeconds: 30,
  completedDate: toShanghaiDateKey(new Date()),
})

const isEdit = computed(() => Boolean(props.editingRecord))

watch(
  () => [props.open, props.editingRecord] as const,
  ([isOpen, rec]) => {
    if (!isOpen) return
    submitError.value = ''
    submitting.value = false
    if (rec) {
      form.exerciseId = rec.exerciseId
      form.exerciseTitle = rec.exerciseTitle
      form.durationSeconds = rec.durationSeconds
      form.completedDate = toShanghaiDateKey(rec.completedAt ?? rec.createdAt)
    } else {
      const firstEx = store.exercises.value[0]
      form.exerciseId = firstEx?.id ?? 'ex_eye_20_20_20'
      form.exerciseTitle = firstEx?.title ?? '20-20-20 护眼'
      form.durationSeconds = firstEx?.durationSeconds ?? 20
      form.completedDate = toShanghaiDateKey(new Date())
    }
  },
  { immediate: true }
)

const handleSelectExercise = () => {
  const matched = store.findExerciseById(form.exerciseId)
  if (matched) {
    form.exerciseTitle = matched.title
    if (!isEdit.value) {
      form.durationSeconds = matched.durationSeconds
    }
  }
}

const handleSubmit = async () => {
  if (submitting.value) return
  submitError.value = ''
  submitting.value = true

  try {
    const safeDuration = Math.max(1, Math.min(1800, Math.floor(Number(form.durationSeconds) || 20)))
    const safeTitle = form.exerciseTitle.trim() || '自主微运动'

    if (props.editingRecord) {
      const oldDate = toShanghaiDateKey(
        props.editingRecord.completedAt ?? props.editingRecord.createdAt
      )
      let nextCompletedAt = props.editingRecord.completedAt
      if (form.completedDate !== oldDate || !nextCompletedAt) {
        const shanghaiTime = new Date(Date.now() + 8 * 60 * 60 * 1000).toISOString().slice(11, 19)
        nextCompletedAt = new Date(`${form.completedDate}T${shanghaiTime}+08:00`).toISOString()
      }
      const ok = await store.updateActivityRecord(props.editingRecord.id, {
        exerciseId: form.exerciseId,
        exerciseTitle: safeTitle,
        durationSeconds: safeDuration,
        completedAt: nextCompletedAt,
      })
      if (!ok) {
        submitError.value = store.backendErrorMessage.value || SERVICE_UNAVAILABLE_MESSAGE
        return
      }
      emit('saved', '活动记录已更新，统计与图表已实时重新计算')
    } else {
      const created = await store.addManualActivity({
        exerciseId: form.exerciseId,
        exerciseTitle: safeTitle,
        completedDate: form.completedDate,
        durationSeconds: safeDuration,
      })
      if (!created) {
        submitError.value = store.backendErrorMessage.value || SERVICE_UNAVAILABLE_MESSAGE
        return
      }
      emit('saved', '已手动补录完成记录，看板与图表已实时更新')
    }
    emit('close')
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Transition name="fade-slide">
    <div
      v-if="open"
      data-testid="activity-editor-modal"
      class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div class="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div class="flex items-center justify-between">
          <h3 class="text-lg font-bold text-slate-900">
            {{ isEdit ? '编辑活动记录（纠错同步看板）' : '手动补录微运动记录' }}
          </h3>
          <button
            type="button"
            class="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="关闭弹窗"
            @click="emit('close')"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <div
          v-if="submitError"
          data-testid="activity-editor-error"
          class="mt-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {{ submitError }}
        </div>

        <form class="mt-4 space-y-3.5" @submit.prevent="handleSubmit">
          <div>
            <label class="block text-xs font-medium text-slate-600">微运动动作</label>
            <select
              v-model="form.exerciseId"
              data-testid="activity-editor-exercise"
              class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-emerald-500"
              @change="handleSelectExercise"
            >
              <option v-for="ex in store.exercises.value" :key="ex.id" :value="ex.id">
                {{ ex.title }}（{{ CATEGORY_STYLE_META[ex.category].label }} · {{ ex.durationSeconds }}秒）
              </option>
            </select>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-600">记录显示标题</label>
            <input
              v-model="form.exerciseTitle"
              data-testid="activity-editor-title"
              type="text"
              required
              maxlength="40"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block text-xs font-medium text-slate-600">完成时长（秒）</label>
              <input
                v-model.number="form.durationSeconds"
                data-testid="activity-editor-duration"
                type="number"
                min="1"
                max="1800"
                required
                class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-600">完成日期</label>
              <input
                v-model="form.completedDate"
                data-testid="activity-editor-date"
                type="date"
                required
                class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div class="flex gap-2 pt-2">
            <button
              type="submit"
              data-testid="activity-editor-submit"
              :disabled="submitting"
              class="flex-1 rounded-2xl bg-[#2e7d63] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{ submitting ? '保存中...' : isEdit ? '保存修改' : '确认补录' }}
            </button>
            <button
              type="button"
              class="rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
              @click="emit('close')"
            >
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  </Transition>
</template>
