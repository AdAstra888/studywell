<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  Timer,
  Activity,
  BarChart3,
  Settings2,
  RotateCcw,
  Sparkles,
  Leaf,
} from 'lucide-vue-next'
import { formatSecondsClock, useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'
import ReminderToastCard from '@/components/ReminderToastCard.vue'
import ExerciseGuideModal from '@/components/ExerciseGuideModal.vue'
import ToastContainer from '@/components/ToastContainer.vue'

const route = useRoute()
const router = useRouter()
const store = useStudyWellStore()
const { showToast } = useToast()

const navItems = [
  { path: '/', name: 'focus', label: '专注计时', shortLabel: '专注', icon: Timer },
  { path: '/exercises', name: 'exercises', label: '微运动指导', shortLabel: '微运动', icon: Activity },
  { path: '/records', name: 'records', label: '记录与看板', shortLabel: '看板', icon: BarChart3 },
  { path: '/settings', name: 'settings', label: '模式与设置', shortLabel: '设置', icon: Settings2 },
]

const currentName = computed(() => String(route.name ?? 'focus'))

const handleToggleMode = store.setMode
const modeDialog = ref<HTMLDialogElement | null>(null)
const saveFailed = ref(false)
const confirmSwitch = () => {
  saveFailed.value = !store.confirmModeSwitch()
}
watch(store.pendingSwitch, request => {
  saveFailed.value = false
  if (request) modeDialog.value?.showModal()
  else modeDialog.value?.close()
})
watch(store.mode, target => {
  if (store.phase.value === 'paused') {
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

const handleQuickResetDemo = () => {
  store.resetDemoDataOnly()
  showToast('已一键重置演示示例数据（恢复 66.7% 基准，正常模式数据不受影响）', 'success')
}
</script>

<template>
  <div class="min-h-screen w-full overflow-x-hidden bg-[#f5f7f5] text-slate-800">
    <!-- Top Header -->
    <header class="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-6 sm:py-3">
        <!-- Brand -->
        <button
          type="button"
          class="flex items-center gap-2 text-left"
          @click="router.push('/')"
        >
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[#2e7d63] text-white shadow-xs">
            <Leaf class="h-5 w-5" />
          </div>
          <div class="leading-tight">
            <div class="flex items-center gap-1.5">
              <span class="text-base font-bold tracking-tight text-slate-900">StudyWell</span>
              <span class="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                学憩
              </span>
            </div>
            <p class="hidden text-[11px] text-slate-500 sm:block">大学生自习健康管理系统 · 原型 V1</p>
          </div>
        </button>

        <!-- Desktop Navigation -->
        <nav class="hidden items-center gap-1 rounded-2xl bg-slate-100/80 p-1 md:flex" aria-label="主导航">
          <router-link
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-medium transition"
            :class="
              currentName === item.name
                ? 'bg-white text-emerald-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            "
          >
            <component :is="item.icon" class="h-4 w-4" />
            <span>{{ item.label }}</span>
          </router-link>
        </nav>

        <!-- Mode Switcher & Quick Reset -->
        <div class="flex items-center gap-1.5 sm:gap-2">
          <div
            data-testid="mode-switcher"
            class="flex items-center rounded-xl border p-0.5 text-xs font-medium"
            :class="
              store.isDemoMode.value
                ? 'border-amber-200 bg-amber-50/90'
                : 'border-emerald-200 bg-emerald-50/80'
            "
          >
            <button
              type="button"
              data-testid="mode-btn-demo"
              class="flex items-center gap-1 rounded-lg px-2 py-1 transition sm:px-2.5"
              :class="
                store.isDemoMode.value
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
              class="rounded-lg px-2 py-1 transition sm:px-2.5"
              :class="
                !store.isDemoMode.value
                  ? 'bg-[#2e7d63] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              "
              @click="handleToggleMode('normal')"
            >
              正常模式
            </button>
          </div>

          <button
            v-if="store.isDemoMode.value"
            type="button"
            data-testid="topbar-reset-demo"
            title="重置示例数据（不影响正常模式）"
            class="hidden items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 sm:flex"
            @click="handleQuickResetDemo"
          >
            <RotateCcw class="h-3.5 w-3.5" />
            <span>重置示例</span>
          </button>
        </div>
      </div>

      <!-- Mode Banner -->
      <div
        v-if="store.isDemoMode.value"
        data-testid="demo-mode-banner"
        class="border-t border-amber-200/70 bg-amber-50/90 px-3 py-1.5 text-center text-[11px] font-medium text-amber-900 sm:text-xs"
      >
        当前为「演示模式」：全链路时间加速（专注 {{ store.settings.value.demoFocusSeconds }} 秒 · 延后 {{ store.settings.value.demoSnoozeSeconds }} 秒 · 微运动 5 秒），示例数据独立存储
      </div>
      <div
        v-else
        data-testid="normal-mode-banner"
        class="border-t border-emerald-200/70 bg-emerald-50/70 px-3 py-1.5 text-center text-[11px] font-medium text-emerald-900 sm:text-xs"
      >
        当前为「正常模式」：真实时长（专注 {{ store.settings.value.normalFocusMinutes }} 分钟 · 延后 {{ store.settings.value.normalSnoozeMinutes }} 分钟 · 动作真实时长），与示例数据完全隔离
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
      <div class="grid grid-cols-4 gap-1">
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

    <dialog
      ref="modeDialog" aria-labelledby="switch-title" aria-describedby="switch-note"
      class="m-auto w-[min(410px,92vw)] rounded-3xl border border-emerald-100 bg-white p-6 text-slate-800 shadow-xl backdrop:bg-slate-950/35"
      @cancel.prevent="store.cancelModeSwitch()"
    >
      <h2 id="switch-title" class="text-lg font-bold">保存本轮进度再切换？</h2>
      <div class="my-4 flex justify-between rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
        <span>已专注 <b class="font-mono">{{ formatSecondsClock(store.currentSession.value?.elapsedFocusSeconds ?? 0) }}</b></span>
        <span>剩余 <b class="font-mono">{{ formatSecondsClock(store.focusRemainingSeconds.value) }}</b></span>
      </div>
      <p id="switch-note" class="text-sm leading-6 text-slate-600">
        切换到{{ store.pendingSwitch.value?.target === 'normal' ? '正常' : '演示' }}模式后，本轮会保存在此浏览器中。切回来时计时保持暂停，由你决定何时继续。
      </p>
      <p v-if="saveFailed" role="alert" class="mt-2 text-sm text-rose-700">进度保存失败，暂未切换。请检查浏览器存储权限。</p>
      <div class="mt-5 flex gap-3">
        <button autofocus type="button" class="rounded-xl border border-slate-200 px-5 py-3 text-sm" @click="store.cancelModeSwitch()">取消</button>
        <button type="button" data-testid="mode-confirm" class="flex-1 rounded-xl bg-[#2e7d63] py-3 text-sm font-semibold text-white" @click="confirmSwitch">保存并切换</button>
      </div>
    </dialog>

    <!-- Global Toasts -->
    <ToastContainer />
  </div>
</template>
