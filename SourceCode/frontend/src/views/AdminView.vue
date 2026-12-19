<script setup lang="ts">
import { onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import {
  Shield,
  Users,
  Dumbbell,
  MessageSquare,
  Plus,
  Pencil,
  Trash2,
  RefreshCw,
  Lock,
  Star,
  X,
} from 'lucide-vue-next'
import type { AuthUser, ExerciseCategory, ExerciseItem, UserFeedback } from '@/types/studywell'
import {
  CATEGORY_STYLE_META,
  toShanghaiDateKey,
  useStudyWellStore,
} from '@/store/studywellStore'
import {
  ApiClientError,
  SERVICE_UNAVAILABLE_MESSAGE,
  adminCreateExerciseApi,
  adminDeleteExerciseApi,
  adminDeleteFeedbackApi,
  adminListExercisesApi,
  adminListFeedbacksApi,
  adminListUsersApi,
  adminUpdateExerciseApi,
  adminUpdateUserStatusApi,
} from '@/api/client'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

const activeTab = ref<'users' | 'exercises' | 'feedbacks'>('users')
const loading = ref(false)
const users = ref<AuthUser[]>([])
const adminExercises = ref<ExerciseItem[]>([])
const adminFeedbacks = ref<UserFeedback[]>([])

// Exercise Create/Edit Modal state
const exModalOpen = ref(false)
const editingEx = ref<ExerciseItem | null>(null)
const exSubmitting = ref(false)
const exFormError = ref('')
const exForm = reactive({
  title: '',
  category: 'cervical' as ExerciseCategory,
  durationSeconds: 45,
  demoDurationSeconds: 5,
  sceneTip: '坐在座位上即可完成，安静不打扰周围同学。',
  benefit: '舒缓久坐疲劳，帮助恢复专注状态。',
  stepsText: '坐直放松双肩，保持自然呼吸\n轻柔完成动作并保持数秒\n缓慢复原，重复 2~3 组',
})

const formatShanghaiDateTime = (iso: string) => {
  const datePart = toShanghaiDateKey(iso)
  const shanghaiMs = new Date(iso).getTime() + 8 * 60 * 60 * 1000
  const timePart = new Date(shanghaiMs).toISOString().slice(11, 16)
  return `${datePart} ${timePart}`
}

const loadAllAdminData = async () => {
  if (!store.backendAvailable.value || !store.isAdmin.value) return
  loading.value = true
  try {
    const [uList, eList, fList] = await Promise.all([
      adminListUsersApi(),
      adminListExercisesApi(),
      adminListFeedbacksApi(),
    ])
    users.value = uList
    adminExercises.value = eList
    adminFeedbacks.value = fList
  } catch (err) {
    const msg =
      err instanceof ApiClientError && err.message ? err.message : SERVICE_UNAVAILABLE_MESSAGE
    showToast(msg, 'error', 4800)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadAllAdminData()
})

watch(
  () => [store.backendAvailable.value, store.isAdmin.value] as const,
  ([avail, admin]) => {
    if (avail && admin) {
      void loadAllAdminData()
    } else {
      users.value = []
      adminExercises.value = []
      adminFeedbacks.value = []
    }
  }
)

const handleToggleUserStatus = async (u: AuthUser) => {
  try {
    const updated = await adminUpdateUserStatusApi(u.id, !u.isActive)
    users.value = users.value.map((item) => (item.id === u.id ? updated : item))
    showToast(
      updated.isActive ? `已重新启用账号「${updated.username}」` : `已禁用账号「${updated.username}」`,
      updated.isActive ? 'success' : 'warning'
    )
  } catch (err) {
    const msg =
      err instanceof ApiClientError && err.message ? err.message : SERVICE_UNAVAILABLE_MESSAGE
    showToast(msg, 'error', 4800)
  }
}

const openCreateExercise = () => {
  editingEx.value = null
  exFormError.value = ''
  exForm.title = ''
  exForm.category = 'shoulder'
  exForm.durationSeconds = 45
  exForm.demoDurationSeconds = 5
  exForm.sceneTip = '坐在座位上即可完成，安静不打扰周围同学。'
  exForm.benefit = '放松久坐带来的肌肉紧张，恢复学习精力。'
  exForm.stepsText = '坐直放松双肩，自然呼吸\n缓慢舒展目标部位并保持 5 秒\n缓慢复原，重复 3 轮'
  exModalOpen.value = true
}

const openEditExercise = (item: ExerciseItem) => {
  editingEx.value = item
  exFormError.value = ''
  exForm.title = item.title
  exForm.category = item.category
  exForm.durationSeconds = item.durationSeconds
  exForm.demoDurationSeconds = item.demoDurationSeconds
  exForm.sceneTip = item.sceneTip
  exForm.benefit = item.benefit
  exForm.stepsText = item.steps.join('\n')
  exModalOpen.value = true
}

const handleSaveExercise = async () => {
  if (exSubmitting.value) return
  exFormError.value = ''
  const title = exForm.title.trim()
  const steps = exForm.stepsText
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

  if (!title) {
    exFormError.value = '请填写动作标题'
    return
  }
  if (steps.length === 0) {
    exFormError.value = '请至少填写一条动作步骤'
    return
  }

  exSubmitting.value = true
  try {
    const payload = {
      title,
      category: exForm.category,
      durationSeconds: Math.max(5, Math.min(300, Math.floor(Number(exForm.durationSeconds) || 45))),
      demoDurationSeconds: Math.max(
        2,
        Math.min(30, Math.floor(Number(exForm.demoDurationSeconds) || 5))
      ),
      sceneTip: exForm.sceneTip.trim() || '适合自习室与宿舍安静完成。',
      benefit: exForm.benefit.trim() || '缓解久坐僵硬与疲劳。',
      steps,
    }

    if (editingEx.value) {
      const updated = await adminUpdateExerciseApi(editingEx.value.id, payload)
      adminExercises.value = adminExercises.value.map((e) => (e.id === updated.id ? updated : e))
      showToast(`已保存动作「${updated.title}」的修改`, 'success')
    } else {
      const created = await adminCreateExerciseApi(payload)
      adminExercises.value = [...adminExercises.value, created]
      showToast(`已新增微运动动作「${created.title}」`, 'success')
    }
    await store.refreshExercisesFromBackend()
    exModalOpen.value = false
  } catch (err) {
    const msg =
      err instanceof ApiClientError && err.message ? err.message : SERVICE_UNAVAILABLE_MESSAGE
    exFormError.value = msg
    showToast(msg, 'error', 4800)
  } finally {
    exSubmitting.value = false
  }
}

const handleDeleteExercise = async (item: ExerciseItem) => {
  try {
    await adminDeleteExerciseApi(item.id)
    adminExercises.value = adminExercises.value.filter((e) => e.id !== item.id)
    await store.refreshExercisesFromBackend()
    showToast(`已删除动作「${item.title}」`, 'warning')
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 409) {
      showToast('该动作已被历史活动记录引用，为保护历史统计数据暂不可删除', 'warning', 4800)
      return
    }
    const msg =
      err instanceof ApiClientError && err.message ? err.message : SERVICE_UNAVAILABLE_MESSAGE
    showToast(msg, 'error', 4800)
  }
}

const handleDeleteFeedback = async (fb: UserFeedback) => {
  try {
    await adminDeleteFeedbackApi(fb.id)
    adminFeedbacks.value = adminFeedbacks.value.filter((f) => f.id !== fb.id)
    showToast('已删除该条用户反馈', 'warning')
  } catch (err) {
    const msg =
      err instanceof ApiClientError && err.message ? err.message : SERVICE_UNAVAILABLE_MESSAGE
    showToast(msg, 'error', 4800)
  }
}
</script>

<template>
  <div class="space-y-5">
    <!-- Guard: Static Mode or Non-Admin -->
    <section
      v-if="!store.backendAvailable.value || !store.isAdmin.value"
      data-testid="admin-permission-denied"
      class="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs"
    >
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-600">
        <Lock class="h-6 w-6" />
      </div>
      <h1 class="mt-4 text-lg font-bold text-slate-900">仅管理员可访问</h1>
      <p class="mt-1.5 text-xs leading-relaxed text-slate-500">
        <template v-if="!store.backendAvailable.value">
          当前处于纯前端静态模式，管理后台需连接服务端数据库后使用。
        </template>
        <template v-else-if="store.authUser.value">
          当前登录账号为普通学生角色，无权访问系统管理后台。
        </template>
        <template v-else>
          请先点击页面右上角「登录 / 注册」，使用管理员账号登录后进入管理后台。
        </template>
      </p>
      <div class="mt-5 flex justify-center gap-2">
        <button
          type="button"
          class="rounded-2xl bg-[#2e7d63] px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
          @click="router.push('/')"
        >
          返回专注首页
        </button>
      </div>
    </section>

    <!-- Admin Management Workspace -->
    <template v-else>
      <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
              <Shield class="h-5 w-5" />
            </div>
            <div>
              <h1 class="text-lg font-bold text-slate-900 sm:text-xl">系统管理后台</h1>
              <p class="text-xs text-slate-500">
                管理员权限已验证，所有账号、动作库与反馈操作均实时保存到服务端数据库
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="admin-refresh-btn"
            :disabled="loading"
            class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
            @click="loadAllAdminData"
          >
            <RefreshCw class="h-3.5 w-3.5" :class="{ 'animate-spin': loading }" />
            刷新数据
          </button>
        </div>

        <!-- Admin Tabs -->
        <div class="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            data-testid="admin-tab-users"
            class="flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'users'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="activeTab = 'users'"
          >
            <Users class="h-3.5 w-3.5" />
            用户状态管理 ({{ users.length }})
          </button>
          <button
            type="button"
            data-testid="admin-tab-exercises"
            class="flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'exercises'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="activeTab = 'exercises'"
          >
            <Dumbbell class="h-3.5 w-3.5" />
            动作库管理 ({{ adminExercises.length }})
          </button>
          <button
            type="button"
            data-testid="admin-tab-feedbacks"
            class="flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'feedbacks'
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            "
            @click="activeTab = 'feedbacks'"
          >
            <MessageSquare class="h-3.5 w-3.5" />
            用户反馈管理 ({{ adminFeedbacks.length }})
          </button>
        </div>
      </section>

      <!-- Tab 1: Users Management -->
      <section
        v-if="activeTab === 'users'"
        data-testid="admin-users-panel"
        class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <div class="mb-4">
          <h2 class="text-sm font-bold text-slate-900">注册用户列表</h2>
          <p class="mt-0.5 text-xs text-slate-500">
            禁用账号后，该用户正在进行的会话将立即失效且无法重新登录
          </p>
        </div>

        <div v-if="users.length > 0" class="space-y-2.5">
          <div
            v-for="u in users"
            :key="u.id"
            :data-testid="`admin-user-row-${u.username}`"
            class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-slate-900">{{ u.displayName }}</span>
                <span class="text-xs text-slate-500">@{{ u.username }}</span>
                <span
                  class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  :class="
                    u.role === 'admin'
                      ? 'bg-violet-100 text-violet-800'
                      : 'bg-sky-100 text-sky-800'
                  "
                >
                  {{ u.role === 'admin' ? '管理员' : '学生' }}
                </span>
                <span
                  :data-testid="`admin-user-status-${u.username}`"
                  class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  :class="
                    u.isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-700'
                  "
                >
                  {{ u.isActive ? '正常启用' : '已禁用' }}
                </span>
              </div>
              <p class="mt-1 text-[11px] text-slate-400">
                注册时间：{{ formatShanghaiDateTime(u.createdAt) }}
              </p>
            </div>

            <div class="flex shrink-0 items-center self-end sm:self-center">
              <button
                v-if="u.id !== store.authUser.value?.id"
                type="button"
                :data-testid="`admin-toggle-user-${u.username}`"
                class="rounded-xl border px-3 py-1.5 text-xs font-semibold transition"
                :class="
                  u.isActive
                    ? 'border-rose-200 bg-white text-rose-600 hover:bg-rose-50'
                    : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                "
                @click="handleToggleUserStatus(u)"
              >
                {{ u.isActive ? '禁用账号' : '启用账号' }}
              </button>
              <span
                v-else
                class="rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400"
              >
                当前登录账号
              </span>
            </div>
          </div>
        </div>
        <div
          v-else
          class="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500"
        >
          暂无注册用户
        </div>
      </section>

      <!-- Tab 2: Exercises Management -->
      <section
        v-else-if="activeTab === 'exercises'"
        data-testid="admin-exercises-panel"
        class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-sm font-bold text-slate-900">微运动动作库维护</h2>
            <p class="mt-0.5 text-xs text-slate-500">
              新增、编辑或删除动作将同步更新到所有用户的微运动动作库
            </p>
          </div>
          <button
            type="button"
            data-testid="admin-btn-add-exercise"
            class="flex items-center gap-1.5 rounded-2xl bg-[#2e7d63] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800"
            @click="openCreateExercise"
          >
            <Plus class="h-3.5 w-3.5" />
            新增微运动
          </button>
        </div>

        <div class="space-y-2.5">
          <div
            v-for="ex in adminExercises"
            :key="ex.id"
            data-testid="admin-exercise-row"
            class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-sm font-semibold text-slate-900">{{ ex.title }}</span>
                <span
                  class="rounded-full border px-2 py-0.5 text-[11px] font-medium"
                  :class="[
                    CATEGORY_STYLE_META[ex.category].bgClass,
                    CATEGORY_STYLE_META[ex.category].textClass,
                  ]"
                >
                  {{ CATEGORY_STYLE_META[ex.category].label }}
                </span>
                <span class="text-xs text-slate-500">
                  标准 {{ ex.durationSeconds }} 秒 / 演示 {{ ex.demoDurationSeconds }} 秒
                </span>
                <span
                  v-if="ex.isBuiltIn"
                  class="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                >
                  内置
                </span>
              </div>
              <p class="mt-1 text-xs text-slate-500">{{ ex.benefit }}</p>
            </div>

            <div class="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
              <button
                type="button"
                data-testid="admin-btn-edit-exercise"
                class="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-emerald-300 hover:text-emerald-700"
                @click="openEditExercise(ex)"
              >
                <Pencil class="h-3.5 w-3.5" />
                编辑
              </button>
              <button
                type="button"
                data-testid="admin-btn-delete-exercise"
                class="flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                @click="handleDeleteExercise(ex)"
              >
                <Trash2 class="h-3.5 w-3.5" />
                删除
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Tab 3: Feedbacks Management -->
      <section
        v-else
        data-testid="admin-feedbacks-panel"
        class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs"
      >
        <div class="mb-4">
          <h2 class="text-sm font-bold text-slate-900">用户反馈列表</h2>
          <p class="mt-0.5 text-xs text-slate-500">
            查看全站用户提交的真实使用建议与评分，支持清理无效反馈
          </p>
        </div>

        <div v-if="adminFeedbacks.length > 0" class="space-y-2.5">
          <div
            v-for="fb in adminFeedbacks"
            :key="fb.id"
            data-testid="admin-feedback-row"
            class="flex flex-col justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 sm:flex-row sm:items-center"
          >
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span
                  class="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                  :class="
                    fb.source === 'demo'
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-100 text-emerald-800'
                  "
                >
                  {{ fb.source === 'demo' ? '演示模式' : '正常模式' }}
                </span>
                <span
                  v-if="fb.rating !== null"
                  class="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600"
                >
                  <Star class="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {{ fb.rating }} 分
                </span>
                <span class="text-xs text-slate-400">
                  {{ formatShanghaiDateTime(fb.createdAt) }}
                </span>
              </div>
              <p class="mt-1.5 text-sm leading-relaxed text-slate-800">{{ fb.content }}</p>
            </div>

            <button
              type="button"
              data-testid="admin-btn-delete-feedback"
              class="flex shrink-0 items-center gap-1 self-end rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600 sm:self-center"
              @click="handleDeleteFeedback(fb)"
            >
              <Trash2 class="h-3.5 w-3.5" />
              删除反馈
            </button>
          </div>
        </div>
        <div
          v-else
          class="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500"
        >
          暂无用户提交的反馈
        </div>
      </section>

      <!-- Admin Exercise Create/Edit Modal -->
      <Transition name="fade-slide">
        <div
          v-if="exModalOpen"
          data-testid="admin-exercise-modal"
          class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <div class="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-bold text-slate-900">
                {{ editingEx ? '编辑微运动动作' : '新增微运动动作' }}
              </h3>
              <button
                type="button"
                class="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="关闭弹窗"
                @click="exModalOpen = false"
              >
                <X class="h-5 w-5" />
              </button>
            </div>

            <div
              v-if="exFormError"
              class="mt-3 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              {{ exFormError }}
            </div>

            <form class="mt-4 space-y-3" @submit.prevent="handleSaveExercise">
              <div>
                <label class="block text-xs font-medium text-slate-600">动作标题</label>
                <input
                  v-model="exForm.title"
                  data-testid="admin-ex-title"
                  type="text"
                  required
                  maxlength="40"
                  placeholder="例如：桌边肩胛放松"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div class="grid grid-cols-3 gap-2.5">
                <div>
                  <label class="block text-xs font-medium text-slate-600">部位分类</label>
                  <select
                    v-model="exForm.category"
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
                    v-model.number="exForm.durationSeconds"
                    type="number"
                    min="5"
                    max="300"
                    required
                    class="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label class="block text-xs font-medium text-slate-600">演示时长(秒)</label>
                  <input
                    v-model.number="exForm.demoDurationSeconds"
                    type="number"
                    min="2"
                    max="30"
                    required
                    class="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-600">场景提示</label>
                <input
                  v-model="exForm.sceneTip"
                  type="text"
                  maxlength="120"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-600">健康益处</label>
                <input
                  v-model="exForm.benefit"
                  type="text"
                  maxlength="120"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label class="block text-xs font-medium text-slate-600">动作步骤（每行一步）</label>
                <textarea
                  v-model="exForm.stepsText"
                  rows="3"
                  class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-emerald-500"
                ></textarea>
              </div>

              <div class="flex gap-2 pt-2">
                <button
                  type="submit"
                  data-testid="admin-ex-submit"
                  :disabled="exSubmitting"
                  class="flex-1 rounded-2xl bg-[#2e7d63] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-60"
                >
                  {{ exSubmitting ? '保存中...' : editingEx ? '保存修改' : '确认新增' }}
                </button>
                <button
                  type="button"
                  class="rounded-2xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
                  @click="exModalOpen = false"
                >
                  取消
                </button>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </template>
  </div>
</template>
