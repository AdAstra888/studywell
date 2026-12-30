<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Timer,
  Activity,
  BarChart3,
  Settings2,
  RotateCcw,
  Sparkles,
  Leaf,
  Shield,
  LogIn,
  LogOut,
  AlertTriangle,
  RefreshCw,
  Database,
} from 'lucide-vue-next'
import { formatSecondsClock, useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'
import ReminderToastCard from '@/components/ReminderToastCard.vue'
import ExerciseGuideModal from '@/components/ExerciseGuideModal.vue'
import AuthModal from '@/components/AuthModal.vue'
import ToastContainer from '@/components/ToastContainer.vue'

const route = useRoute()
const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

const authModalOpen = ref(false)
const retrying = ref(false)
const modeSaveFailed = ref(false)
const confirmingModeSwitch = ref(false)

const baseNavItems = [
  { path: '/', name: 'focus', label: '专注计时', shortLabel: '专注', icon: Timer },
  { path: '/exercises', name: 'exercises', label: '微运动指导', shortLabel: '微运动', icon: Activity },
  { path: '/records', name: 'records', label: '记录与看板', shortLabel: '看板', icon: BarChart3 },
  { path: '/settings', name: 'settings', label: '模式与设置', shortLabel: '设置', icon: Settings2 },
]

const navItems = computed(() => {
  if (store.backendAvailable.value && store.isAdmin.value) {
    return [
      ...baseNavItems,
      { path: '/admin', name: 'admin', label: '管理后台', shortLabel: '管理', icon: Shield },
    ]
  }
  return baseNavItems
})

const currentName = computed(() => String(route.name ?? 'focus'))

const persistenceModeLabel = computed(() => {
  if (!store.backendChecked.value) return ''
  return store.backendAvailable.value
    ? '后端持久化（服务端实时保存）'
    : '纯前端静态（仅本地浏览器保存）'
})

const persistenceModeShortLabel = computed(() => {
  if (!store.backendChecked.value) return ''
  return store.backendAvailable.value ? '服务端实时保存' : '本地静态保存'
})

const handleToggleMode = async (target: 'demo' | 'normal') => {
  await store.setMode(target)
}

const handleConfirmModeSwitch = async () => {
  if (confirmingModeSwitch.value) return
  confirmingModeSwitch.value = true
  try {
    const ok = await store.confirmModeSwitch()
    modeSaveFailed.value = !ok
  } finally {
    confirmingModeSwitch.value = false
  }
}

const handleCancelModeSwitch = async () => {
  if (confirmingModeSwitch.value) return
  modeSaveFailed.value = false
  await store.cancelModeSwitch()
}

const handleModeDialogKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && store.pendingSwitch.value) {
    e.preventDefault()
    void handleCancelModeSwitch()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleModeDialogKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleModeDialogKeydown)
})

watch(store.pendingSwitch, () => {
  modeSaveFailed.value = false
})

watch(store.mode, (target) => {
  if (store.backendAvailable.value && store.backendDisconnected.value) return
  if (store.lastModeSwitchRestoredParked.value || store.phase.value === 'paused') {
    showToast('已找回上一轮进度，请在专注计时页手动继续。', 'success')
    return
  }
  showToast(
    target === 'demo'
      ? `已切换至「演示模式」：专注 ${store.settings.value.demoFocusSeconds} 秒 / 延后 ${store.settings.value.demoSnoozeSeconds} 秒 / 微运动 5 秒`
      : `已切换至「正常模式」：真实时长（专注 ${store.settings.value.normalFocusMinutes} 分钟 / 延后 ${store.settings.value.normalSnoozeMinutes} 分钟），与示例数据完全隔离`,
    'info'
  )
})

const handleQuickResetDemo = async () => {
  const ok = await store.resetDemoDataOnly()
  if (ok) {
    showToast('已一键重置演示示例数据（恢复 66.7% 基准，正常模式数据不受影响）', 'success')
  }
}

const handleLogout = async () => {
  await store.logoutAccount()
  if (route.name === 'admin') {
    await router.push('/')
  }
  showToast('已退出登录，当前为访客模式', 'info')
}

const handleRetryConnection = async () => {
  if (retrying.value) return
  retrying.value = true
  try {
    const ok = await store.retryBackendConnection()
    if (ok) {
      showToast('已恢复与本地服务的连接，数据已重新同步', 'success')
    } else {
      showToast('服务暂不可用，请确认本地服务已启动后再试', 'error', 4000)
    }
  } finally {
    retrying.value = false
  }
}
</script>

<template>
  <p v-if="store.booting.value" role="status" class="p-6">正在加载学憩…</p>
  <div v-else :inert="store.isHydrating.value" class="min-h-screen w-full overflow-x-hidden bg-[#f8f5ef] text-slate-800">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5 sm:py-3">
        <!-- Brand -->
        <button
          type="button"
          class="flex items-center gap-2 text-left"
          @click="router.push('/')"
        >
          <div class="sw-brand-solid flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl shadow-xs">
            <Leaf class="h-5 w-5" />
          </div>
          <div class="leading-tight">
            <div class="flex items-center gap-1.5">
              <span class="text-base font-bold tracking-tight text-slate-900">StudyWell</span>
              <span class="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                学憩
              </span>
            </div>
            <p class="hidden text-[11px] text-slate-500 sm:block">大学生自习健康管理系统</p>
          </div>
        </button>

        <!-- Desktop Navigation -->
        <nav class="hidden items-center gap-0.5 rounded-2xl bg-slate-100/80 p-1 md:flex" aria-label="主导航">
          <router-link
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            :data-testid="`nav-link-${item.name}`"
            class="flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium whitespace-nowrap transition lg:px-3 lg:text-sm"
            :class="
              currentName === item.name
                ? 'bg-white text-emerald-800 font-bold shadow-xs ring-1 ring-emerald-200/80'
                : 'text-slate-600 hover:text-slate-900'
            "
          >
            <component :is="item.icon" class="h-4 w-4" />
            <span>{{ item.label }}</span>
          </router-link>
        </nav>

        <!-- Mode Switcher, Quick Reset & Account Pill -->
        <div class="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div
            data-testid="mode-switcher"
            class="flex items-center rounded-xl border p-0.5 text-xs font-medium"
            :class="
              store.isSwitchingMode.value
                ? 'border-slate-200 bg-slate-100/90'
                : store.isDemoMode.value
                  ? 'border-amber-200 bg-amber-50/90'
                  : 'border-emerald-200 bg-emerald-50/80'
            "
          >
            <button
              type="button"
              data-testid="mode-btn-demo"
              :disabled="store.isSwitchingMode.value"
              class="flex items-center gap-1 rounded-lg px-2 py-1 whitespace-nowrap transition sm:px-2.5"
              :class="
                !store.isSwitchingMode.value && store.isDemoMode.value
                  ? 'bg-amber-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
              @click="handleToggleMode('demo')"
            >
              <Sparkles class="h-3 w-3 shrink-0" />
              <span>演示模式</span>
            </button>
            <button
              type="button"
              data-testid="mode-btn-normal"
              :disabled="store.isSwitchingMode.value"
              class="rounded-lg px-2 py-1 whitespace-nowrap transition sm:px-2.5"
              :class="
                !store.isSwitchingMode.value && !store.isDemoMode.value
                  ? 'sw-brand-solid shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
              @click="handleToggleMode('normal')"
            >
              正常模式
            </button>
          </div>

          <button
            v-if="!store.isSwitchingMode.value && store.isDemoMode.value"
            type="button"
            data-testid="topbar-reset-demo"
            title="重置示例数据（不影响正常模式）"
            class="hidden items-center gap-1 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium whitespace-nowrap text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 xl:flex"
            @click="handleQuickResetDemo"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            <span>重置示例</span>
          </button>

          <!-- Account Pill (shown in Backend Persistence Mode) -->
          <template v-if="store.backendAvailable.value">
            <button
              v-if="!store.authUser.value"
              type="button"
              data-testid="topbar-auth-btn"
              class="flex items-center gap-1 rounded-xl border border-emerald-200 bg-white px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap text-emerald-800 transition hover:bg-emerald-50"
              @click="authModalOpen = true"
            >
              <LogIn class="h-3.5 w-3.5 shrink-0" />
              <span>登录 / 注册</span>
            </button>

            <div
              v-else
              data-testid="topbar-user-pill"
              class="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1 text-xs"
            >
              <span class="max-w-[84px] truncate font-semibold text-slate-800 sm:max-w-[110px]">
                {{ store.authUser.value.displayName }}
              </span>
              <span
                class="rounded-md px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap"
                :class="
                  store.isAdmin.value
                    ? 'bg-violet-100 text-violet-800'
                    : 'bg-emerald-100 text-emerald-800'
                "
              >
                {{ store.isAdmin.value ? '管理员' : '学生' }}
              </span>
              <button
                type="button"
                data-testid="topbar-logout-btn"
                title="退出登录"
                class="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-slate-500 transition hover:bg-slate-100 hover:text-rose-600"
                @click="handleLogout"
              >
                <LogOut class="h-3 w-3" />
                <span>退出</span>
              </button>
            </div>
          </template>
        </div>
      </div>

      <!-- Mode & Persistence Indicator Banner -->
      <div
        v-if="store.isSwitchingMode.value"
        data-testid="mode-switching-banner"
        role="status"
        aria-live="polite"
        class="border-t border-slate-200 bg-slate-100 px-2.5 py-1 text-center text-[11px] font-medium text-slate-700 sm:px-3 sm:py-1.5 sm:text-xs"
      >
        <span>正在切换模式… 正在同步设置与计时状态</span>
      </div>
      <div
        v-else-if="store.isDemoMode.value"
        data-testid="demo-mode-banner"
        class="border-t border-amber-200/80 bg-amber-50 px-2.5 py-1 text-center text-[11px] font-medium text-amber-900 sm:px-3 sm:py-1.5 sm:text-xs"
      >
        <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
          <span class="hidden sm:inline">
            快速体验：专注 {{ store.settings.value.demoFocusSeconds }} 秒 · 延后 {{ store.settings.value.demoSnoozeSeconds }} 秒 · 动作 5 秒，与正常记录隔离
          </span>
          <span class="sm:hidden">
            快速体验({{ store.settings.value.demoFocusSeconds }}秒) · 隔离存储
          </span>
          <span
            v-if="persistenceModeLabel"
            data-testid="persistence-mode-badge"
            class="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-amber-200"
          >
            <Database class="h-3 w-3 shrink-0 text-emerald-700" />
            <span class="hidden sm:inline">{{ persistenceModeLabel }}</span>
            <span class="sm:hidden">{{ persistenceModeShortLabel }}</span>
          </span>
        </div>
      </div>
      <div
        v-else
        data-testid="normal-mode-banner"
        class="border-t border-emerald-200/80 bg-emerald-50 px-2.5 py-1 text-center text-[11px] font-medium text-emerald-900 sm:px-3 sm:py-1.5 sm:text-xs"
      >
        <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
          <span class="hidden sm:inline">
            真实计时（专注 {{ store.settings.value.normalFocusMinutes }} 分钟 · 延后 {{ store.settings.value.normalSnoozeMinutes }} 分钟），与示例数据隔离
          </span>
          <span class="sm:hidden">真实计时 · 与示例隔离</span>
          <span
            v-if="persistenceModeLabel"
            data-testid="persistence-mode-badge"
            class="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-emerald-200"
          >
            <Database class="h-3 w-3 shrink-0 text-emerald-700" />
            <span class="hidden sm:inline">{{ persistenceModeLabel }}</span>
            <span class="sm:hidden">{{ persistenceModeShortLabel }}</span>
          </span>
        </div>
      </div>

      <!-- Backend Disconnected Warning Banner (strictly shown if server becomes unreachable) -->
      <div
        v-if="store.backendAvailable.value && store.backendDisconnected.value"
        data-testid="backend-disconnected-banner"
        role="alert"
        class="flex flex-wrap items-center justify-center gap-2 border-t border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800"
      >
        <AlertTriangle class="h-4 w-4 shrink-0 text-rose-600" />
        <span>{{ store.backendErrorMessage.value || '无法连接本地后端服务，当前处于只读/离线告警状态，操作不会保存' }}</span>
        <button
          type="button"
          data-testid="btn-retry-backend"
          :disabled="retrying"
          class="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
          @click="handleRetryConnection"
        >
          <RefreshCw class="h-3 w-3" :class="{ 'animate-spin': retrying }" />
          重试连接
        </button>
      </div>
    </header>

    <!-- Main View Content -->
    <main class="mx-auto w-full max-w-6xl px-3 pt-4 pb-24 sm:px-6 sm:pt-6 md:pb-12">
      <router-view />
    </main>

    <!-- Mobile Bottom Navigation -->
    <nav
      class="fixed right-0 bottom-0 left-0 z-30 border-t border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur-md md:hidden"
      aria-label="移动端导航"
    >
      <div
        class="grid gap-1"
        :class="navItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'"
      >
        <router-link
          v-for="item in navItems"
          :key="item.path"
          :to="item.path"
          class="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition"
          :class="
            currentName === item.name
              ? 'bg-emerald-50 text-emerald-700'
              : 'text-slate-500 hover:text-slate-800'
          "
        >
          <component :is="item.icon" class="h-4 w-4" />
          <span>{{ item.shortLabel }}</span>
        </router-link>
      </div>
    </nav>

    <!-- Global Non-Blocking Gentle Reminder Card -->
    <ReminderToastCard />

    <!-- Global Micro-Exercise Guided Modal -->
    <ExerciseGuideModal />

    <!-- Auth Modal -->
    <AuthModal
      :open="authModalOpen"
      @close="authModalOpen = false"
      @authenticated="(msg) => showToast(msg, 'success')"
    />

    <!-- Mode Switch Save-Progress Confirmation Modal -->
    <Transition name="fade-slide">
      <div
        v-if="store.pendingSwitch.value"
        data-testid="mode-confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="switch-title"
        aria-describedby="switch-note"
        class="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 backdrop-blur-xs sm:items-center sm:p-4"
        @click.self="handleCancelModeSwitch"
      >
        <div class="sw-mode-dialog-card w-full max-w-[420px] p-5 text-slate-800 sm:p-6">
          <h2 id="switch-title" class="text-lg font-extrabold tracking-tight text-slate-900">
            保存本轮进度再切换？
          </h2>
          <div class="sw-theme-tint-box my-4 flex items-center justify-between rounded-2xl px-4 py-3.5 text-sm font-semibold">
            <span>
              已专注
              <b data-testid="mode-confirm-elapsed" class="ml-1 font-mono text-base tabular-nums">
                {{ formatSecondsClock(store.currentSession.value?.elapsedFocusSeconds ?? 0) }}
              </b>
            </span>
            <span>
              剩余
              <b data-testid="mode-confirm-remaining" class="ml-1 font-mono text-base tabular-nums">
                {{ formatSecondsClock(store.focusRemainingSeconds.value) }}
              </b>
            </span>
          </div>
          <p id="switch-note" class="text-sm leading-6 text-slate-600">
            切换到{{ store.pendingSwitch.value.target === 'normal' ? '正常' : '演示' }}模式后，本轮会按当前账号与模式保存在此浏览器中。切回来时计时保持暂停，由你决定何时继续。
          </p>
          <p v-if="modeSaveFailed" role="alert" class="mt-2.5 text-sm font-medium text-rose-700">
            进度保存失败，暂未切换。请检查浏览器存储权限。
          </p>
          <div class="mt-5 flex items-center gap-3">
            <button
              type="button"
              data-testid="mode-cancel"
              :disabled="confirmingModeSwitch"
              class="min-h-[44px] rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              @click="handleCancelModeSwitch"
            >
              取消
            </button>
            <button
              type="button"
              data-testid="mode-confirm"
              :disabled="confirmingModeSwitch"
              class="sw-brand-solid min-h-[44px] flex-1 rounded-2xl px-5 py-2.5 text-sm font-bold shadow-xs transition disabled:opacity-60"
              @click="handleConfirmModeSwitch"
            >
              {{ confirmingModeSwitch ? '保存中...' : '保存并切换' }}
            </button>
          </div>
        </div>
      </div>
    </Transition>

    <!-- Global Toasts -->
    <ToastContainer />
  </div>
</template>
