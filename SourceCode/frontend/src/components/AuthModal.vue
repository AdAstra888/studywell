<script setup lang="ts">
import { reactive, ref, watch } from 'vue'
import { X, LogIn, UserPlus, ShieldCheck } from 'lucide-vue-next'
import { useStudyWellStore } from '@/store/studywellStore'
import { ApiClientError, SERVICE_UNAVAILABLE_MESSAGE } from '@/api/client'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'authenticated', message: string): void
}>()

const store = useStudyWellStore()

const activeTab = ref<'login' | 'register'>('login')
const submitting = ref(false)
const errorText = ref('')

const form = reactive({
  username: '',
  displayName: '',
  password: '',
})

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return
    errorText.value = ''
    submitting.value = false
  }
)

const switchTab = (tab: 'login' | 'register') => {
  activeTab.value = tab
  errorText.value = ''
}

const handleSubmit = async () => {
  if (submitting.value) return
  errorText.value = ''

  const username = form.username.trim()
  const password = form.password

  if (activeTab.value === 'register') {
    if (username.length < 2 || username.length > 32) {
      errorText.value = '用户名长度需在 2~32 个字符之间'
      return
    }
    if (password.length < 6) {
      errorText.value = '密码长度不能少于 6 位'
      return
    }
  } else if (!username || !password) {
    errorText.value = '请输入用户名和密码'
    return
  }

  submitting.value = true
  try {
    if (activeTab.value === 'login') {
      const user = await store.loginWithPassword(username, password)
      form.password = ''
      const roleLabel = user.role === 'admin' ? '管理员' : '学生'
      emit('authenticated', `欢迎回来，${user.displayName}（${roleLabel}）`)
      emit('close')
    } else {
      const user = await store.registerStudent(
        username,
        password,
        form.displayName.trim() || undefined
      )
      form.password = ''
      emit('authenticated', `注册成功，已自动登录：${user.displayName}`)
      emit('close')
    }
  } catch (err) {
    if (err instanceof ApiClientError && err.message) {
      errorText.value = err.message
    } else {
      errorText.value = SERVICE_UNAVAILABLE_MESSAGE
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <Transition name="fade-slide">
    <div
      v-if="open"
      data-testid="auth-modal"
      class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <div class="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
        <div class="flex items-start justify-between gap-3">
          <div>
            <h3 class="text-lg font-bold text-slate-900">
              {{ activeTab === 'login' ? '账号登录' : '学生账号注册' }}
            </h3>
            <p class="mt-0.5 text-xs text-slate-500">
              登录后可独立保存个人自习专注记录、微运动打卡与反馈
            </p>
          </div>
          <button
            type="button"
            class="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="关闭登录弹窗"
            @click="emit('close')"
          >
            <X class="h-5 w-5" />
          </button>
        </div>

        <!-- Tabs -->
        <div class="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            data-testid="auth-tab-login"
            class="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'login'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            "
            @click="switchTab('login')"
          >
            <LogIn class="h-3.5 w-3.5" />
            账号登录
          </button>
          <button
            type="button"
            data-testid="auth-tab-register"
            class="flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition"
            :class="
              activeTab === 'register'
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            "
            @click="switchTab('register')"
          >
            <UserPlus class="h-3.5 w-3.5" />
            学生注册
          </button>
        </div>

        <!-- Error Banner -->
        <div
          v-if="errorText"
          data-testid="auth-error-msg"
          class="mt-3.5 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
        >
          {{ errorText }}
        </div>

        <form class="mt-4 space-y-3.5" @submit.prevent="handleSubmit">
          <div>
            <label class="block text-xs font-medium text-slate-600">用户名</label>
            <input
              v-model="form.username"
              data-testid="auth-username"
              type="text"
              required
              minlength="2"
              maxlength="32"
              autocomplete="username"
              placeholder="2~32 位字母、数字或中文"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div v-if="activeTab === 'register'">
            <label class="block text-xs font-medium text-slate-600">昵称（选填）</label>
            <input
              v-model="form.displayName"
              data-testid="auth-displayname"
              type="text"
              maxlength="32"
              placeholder="留空则默认使用用户名"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-600">密码</label>
            <input
              v-model="form.password"
              data-testid="auth-password"
              type="password"
              required
              minlength="6"
              maxlength="64"
              :autocomplete="activeTab === 'login' ? 'current-password' : 'new-password'"
              placeholder="至少 6 位密码"
              class="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
            />
          </div>

          <div class="flex gap-2 pt-1">
            <button
              type="submit"
              data-testid="auth-submit-btn"
              :disabled="submitting"
              class="flex-1 rounded-2xl bg-[#2e7d63] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {{
                submitting
                  ? '提交中...'
                  : activeTab === 'login'
                    ? '立即登录'
                    : '注册并登录'
              }}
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

        <p class="mt-4 flex items-start gap-1.5 rounded-2xl bg-slate-50 px-3 py-2.5 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck class="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          <span>不登录也可以直接以访客身份体验专注计时与微运动；登录后各账号记录相互隔离、持久化保存。</span>
        </p>
      </div>
    </div>
  </Transition>
</template>
