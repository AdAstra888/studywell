<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { X } from 'lucide-vue-next'
import type { ExerciseCategory, ExerciseItem } from '@/types/studywell'
import { CATEGORY_STYLE_META, useStudyWellStore } from '@/store/studywellStore'

const props = defineProps<{
  open: boolean
  editingExercise: ExerciseItem | null
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'saved', message: string): void
}>()

const store = useStudyWellStore()

const form = reactive({
  title: '',
  category: 'cervical' as ExerciseCategory,
  durationSeconds: 45,
  demoDurationSeconds: 5,
  sceneTip: '坐在座位上即可完成，安静不打扰周围同学。',
  benefit: '',
  stepsText: '',
})

const isEdit = computed(() => Boolean(props.editingExercise))

watch(
  () => [props.open, props.editingExercise] as const,
  ([isOpen, item]) => {
    if (!isOpen) return
    if (item) {
      form.title = item.title
      form.category = item.category
      form.durationSeconds = item.durationSeconds
      form.demoDurationSeconds = item.demoDurationSeconds
      form.sceneTip = item.sceneTip
      form.benefit = item.benefit
      form.stepsText = item.steps.join('\n')
    } else {
      form.title = ''
      form.category = 'cervical'
      form.durationSeconds = 45
      form.demoDurationSeconds = 5
      form.sceneTip = '坐在座位上即可完成，安静无声。'
      form.benefit = '舒缓久坐僵硬与疲劳'
      form.stepsText = '坐直放松双肩，自然呼吸\n轻柔舒展目标部位并保持 10 秒\n缓慢复原，重复 2~3 组'
    }
  },
  { immediate: true }
)

const handleSubmit = () => {
  const steps = form.stepsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

  const payload = {
    title: form.title.trim() || '自定义微运动',
    category: form.category,
    durationSeconds: Math.max(10, Math.min(300, Math.floor(Number(form.durationSeconds) || 45))),
    demoDurationSeconds: Math.max(
      2,
      Math.min(30, Math.floor(Number(form.demoDurationSeconds) || 5))
    ),
    sceneTip: form.sceneTip.trim() || '适合自习室与宿舍安静完成。',
    benefit: form.benefit.trim() || '舒缓久坐疲劳，恢复专注状态。',
    steps: steps.length > 0 ? steps : ['自然呼吸，缓慢活动目标部位即可。'],
  }

  if (props.editingExercise) {
    store.updateLocalPreviewExercise(props.editingExercise.id, payload)
    emit('saved', `已更新动作「${payload.title}」（本地管理预览实时生效）`)
  } else {
    store.addLocalPreviewExercise(payload)
    emit('saved', `已新增动作「${payload.title}」（本地管理预览实时生效）`)
  }
  emit('close')
}
</script>

<template>
  <Transition name="fade-slide">
    <div
      v-if="open"
      data-testid="exercise-editor-modal"
      class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
        <div class="flex items-center justify-between">
          <div>
            <span class="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
              管理预览（本地示例）
            </span>
            <h3 class="mt-1 text-lg font-bold text-slate-900">
              {{ isEdit ? '编辑微运动动作' : '新增微运动动作' }}
            </h3>
          </div>
          <button
            type="button"
            class="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="关闭弹窗"
            @click="emit('close')"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <form class="mt-4 space-y-3" @submit.prevent="handleSubmit">
          <div>
            <label class="block text-xs font-medium text-slate-600">动作标题</label>
            <input
              v-model="form.title"
              data-testid="exercise-editor-name"
              type="text"
              required
              maxlength="32"
              placeholder="例如：肩胛骨后缩放松"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div class="grid grid-cols-3 gap-2.5">
            <div>
              <label class="block text-xs font-medium text-slate-600">部位分类</label>
              <select
                v-model="form.category"
                class="mt-1 w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs outline-none focus:border-emerald-500"
              >
                <option v-for="(meta, key) in CATEGORY_STYLE_META" :key="key" :value="key">
                  {{ meta.label }}
                </option>
              </select>
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-600">标准时长(秒)</label>
              <input
                v-model.number="form.durationSeconds"
                type="number"
                min="10"
                max="300"
                required
                class="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label class="block text-xs font-medium text-slate-600">演示加速(秒)</label>
              <input
                v-model.number="form.demoDurationSeconds"
                type="number"
                min="2"
                max="30"
                required
                class="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-600">自习室/宿舍场景提示</label>
            <input
              v-model="form.sceneTip"
              type="text"
              maxlength="60"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-600">健康益处</label>
            <input
              v-model="form.benefit"
              type="text"
              maxlength="80"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-600">动作步骤（每行一步）</label>
            <textarea
              v-model="form.stepsText"
              rows="3"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
            ></textarea>
          </div>

          <div class="flex gap-2 pt-2">
            <button
              type="submit"
              data-testid="exercise-editor-submit"
              class="flex-1 rounded-2xl bg-[#2e7d63] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
            >
              {{ isEdit ? '保存动作修改' : '确认新增动作' }}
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
