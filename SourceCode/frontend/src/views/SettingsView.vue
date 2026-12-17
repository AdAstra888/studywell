<script setup lang="ts">
import { RotateCcw, Eraser, Database, Sparkles, ShieldCheck, Lock, ArrowRightLeft } from 'lucide-vue-next'
import { useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const store = useStudyWellStore()
const { showToast } = useToast()

const handleSwitchMode = (target: 'demo' | 'normal') => {
  if (store.mode.value === target) return
  store.setMode(target)
  showToast(
    target === 'demo'
      ? `已切换至演示模式（专注 ${store.settings.value.demoFocusSeconds} 秒 / 延后 ${store.settings.value.demoSnoozeSeconds} 秒 / 微运动 5 秒）`
      : `已切换至正常模式（专注 ${store.settings.value.normalFocusMinutes} 分钟 / 延后 ${store.settings.value.normalSnoozeMinutes} 分钟）`,
    'info'
  )
}

const handleUpdateNormalFocus = (minutes: number) => {
  if (store.isDemoMode.value) return
  store.updateSettings({ normalFocusMinutes: minutes })
  showToast(`已保存正常模式单次专注时长：${minutes} 分钟`, 'success')
}

const handleUpdateNormalSnooze = (minutes: number) => {
  if (store.isDemoMode.value) return
  store.updateSettings({ normalSnoozeMinutes: minutes })
  showToast(`已保存正常模式提醒延后时长：${minutes} 分钟`, 'success')
}

const handleUpdateDemoFocus = (seconds: number) => {
  if (!store.isDemoMode.value) return
  store.updateSettings({ demoFocusSeconds: seconds })
  showToast(`已保存演示模式专注时长：${seconds} 秒`, 'success')
}

const handleUpdateDemoSnooze = (seconds: number) => {
  if (!store.isDemoMode.value) return
  store.updateSettings({ demoSnoozeSeconds: seconds })
  showToast(`已保存演示模式延后时长：${seconds} 秒`, 'success')
}

const handleResetDemo = () => {
  store.resetDemoDataOnly()
  showToast('已重置演示示例数据，你的正常模式记录与设置不受影响', 'success')
}

const handleClearDemo = () => {
  store.clearModeDataOnly('demo')
  showToast('已清空演示示例记录，刷新页面也会保持空白，不会影响正常模式数据', 'warning')
}

const handleClearNormal = () => {
  store.clearModeDataOnly('normal')
  showToast('已清空正常模式记录，演示示例数据不受影响', 'warning')
}

const handleResetSettings = () => {
  store.resetCurrentModeSettingsOnly()
  showToast('已恢复当前模式的默认时长设置，已有记录不受影响', 'info')
}
</script>

<template>
  <div class="space-y-5">
    <!-- Mode Switch & Isolation Explanation -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div class="flex items-center gap-2">
        <Sparkles class="h-5 w-5 text-emerald-700" />
        <h1 class="text-lg font-bold text-slate-900 sm:text-xl">模式切换与时长设置</h1>
      </div>
      <p class="mt-1 text-xs leading-relaxed text-slate-500">
        演示示例数据与你的个人正常记录相互独立存储，切换、清空或重置互不干扰。为避免误操作，仅可编辑当前启用模式的参数。
      </p>

      <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
          data-testid="settings-mode-card-demo"
          class="rounded-2xl border p-4 text-left transition"
          :class="
            store.isDemoMode.value
              ? 'border-amber-400 bg-amber-50/80 ring-2 ring-amber-200'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          "
          @click="handleSwitchMode('demo')"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm font-bold text-slate-900">演示模式（全链路加速）</span>
            <span
              v-if="store.isDemoMode.value"
              class="rounded-full bg-amber-500 px-2.5 py-0.5 text-[11px] font-semibold text-white"
            >
              当前使用中
            </span>
          </div>
          <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
            加速专注、延后与微运动倒计时，便于快速体验完整流程，内置近 7 天示例数据。
          </p>
          <p class="mt-2 text-[11px] font-medium text-amber-800">
            示例数据独立保存，随时可一键重置
          </p>
        </button>

        <button
          type="button"
          data-testid="settings-mode-card-normal"
          class="rounded-2xl border p-4 text-left transition"
          :class="
            !store.isDemoMode.value
              ? 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-200'
              : 'border-slate-200 bg-white hover:bg-slate-50'
          "
          @click="handleSwitchMode('normal')"
        >
          <div class="flex items-center justify-between">
            <span class="text-sm font-bold text-slate-900">正常模式（真实时长）</span>
            <span
              v-if="!store.isDemoMode.value"
              class="rounded-full bg-[#2e7d63] px-2.5 py-0.5 text-[11px] font-semibold text-white"
            >
              当前使用中
            </span>
          </div>
          <p class="mt-1.5 text-xs leading-relaxed text-slate-600">
            保留真实自习专注与延后时长，微运动按标准时长倒计时，适合日常学习打卡使用。
          </p>
          <p class="mt-2 text-[11px] font-medium text-emerald-800">
            个人记录独立保存，不受演示重置影响
          </p>
        </button>
      </div>
    </section>

    <!-- Duration Configuration (Strictly Active Mode Editable) -->
    <section class="grid grid-cols-1 gap-5 md:grid-cols-2">
      <!-- Normal Mode Timing -->
      <div
        data-testid="settings-normal-panel"
        class="rounded-3xl border p-5 shadow-xs transition"
        :class="
          !store.isDemoMode.value
            ? 'border-emerald-300 bg-white'
            : 'border-slate-200/80 bg-slate-50/70'
        "
      >
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-bold text-slate-900">正常模式参数（单位：分钟）</h2>
            <p class="mt-0.5 text-xs text-slate-500">日常自习使用的真实专注与延后时长</p>
          </div>
          <span
            v-if="!store.isDemoMode.value"
            class="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800"
          >
            可编辑
          </span>
          <span
            v-else
            class="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
          >
            <Lock class="h-3 w-3" />
            已锁定
          </span>
        </div>

        <!-- Lock Notice when in Demo Mode -->
        <div
          v-if="store.isDemoMode.value"
          data-testid="normal-panel-lock-notice"
          class="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-900"
        >
          <span class="leading-relaxed">
            当前处于演示模式，请先切换至正常模式后再修改正常参数
          </span>
          <button
            type="button"
            data-testid="btn-switch-to-normal-from-lock"
            class="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#2e7d63] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-800"
            @click="handleSwitchMode('normal')"
          >
            <ArrowRightLeft class="h-3.5 w-3.5" />
            立即切换至正常模式
          </button>
        </div>

        <div class="mt-4 space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-700">
              单次专注时长
              <span v-if="!store.isDemoMode.value" data-testid="normal-focus-current" class="text-emerald-700">
                （当前：{{ store.settings.value.normalFocusMinutes }} 分钟）
              </span>
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="m in [25, 45, 60]"
                :key="m"
                type="button"
                :data-testid="`normal-focus-${m}`"
                :disabled="store.isDemoMode.value"
                class="rounded-xl border px-3.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  !store.isDemoMode.value && store.settings.value.normalFocusMinutes === m
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="handleUpdateNormalFocus(m)"
              >
                {{ m }} 分钟
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-700">
              提醒延后时长
              <span v-if="!store.isDemoMode.value" data-testid="normal-snooze-current" class="text-emerald-700">
                （当前：{{ store.settings.value.normalSnoozeMinutes }} 分钟）
              </span>
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="m in [3, 5, 10]"
                :key="m"
                type="button"
                :data-testid="`normal-snooze-${m}`"
                :disabled="store.isDemoMode.value"
                class="rounded-xl border px-3.5 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  !store.isDemoMode.value && store.settings.value.normalSnoozeMinutes === m
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="handleUpdateNormalSnooze(m)"
              >
                {{ m }} 分钟
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Demo Mode Acceleration Timing -->
      <div
        data-testid="settings-demo-panel"
        class="rounded-3xl border p-5 shadow-xs transition"
        :class="
          store.isDemoMode.value
            ? 'border-amber-300 bg-white'
            : 'border-slate-200/80 bg-slate-50/70'
        "
      >
        <div class="flex items-center justify-between gap-2">
          <div>
            <h2 class="text-sm font-bold text-slate-900">演示模式加速参数（单位：秒）</h2>
            <p class="mt-0.5 text-xs text-slate-500">仅在演示模式下生效，加速专注与延后复弹</p>
          </div>
          <span
            v-if="store.isDemoMode.value"
            class="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800"
          >
            可编辑
          </span>
          <span
            v-else
            class="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-medium text-slate-600"
          >
            <Lock class="h-3 w-3" />
            已锁定
          </span>
        </div>

        <!-- Lock Notice when in Normal Mode -->
        <div
          v-if="!store.isDemoMode.value"
          data-testid="demo-panel-lock-notice"
          class="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900"
        >
          <span class="leading-relaxed">
            当前处于正常模式，请先切换至演示模式后再修改演示参数
          </span>
          <button
            type="button"
            data-testid="btn-switch-to-demo-from-lock"
            class="inline-flex shrink-0 items-center gap-1 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-600"
            @click="handleSwitchMode('demo')"
          >
            <ArrowRightLeft class="h-3.5 w-3.5" />
            立即切换至演示模式
          </button>
        </div>

        <div class="mt-4 space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-700">
              演示专注时长
              <span v-if="store.isDemoMode.value" data-testid="demo-focus-current" class="text-amber-700">
                （当前：{{ store.settings.value.demoFocusSeconds }} 秒）
              </span>
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="s in [5, 10, 15, 30]"
                :key="s"
                type="button"
                :data-testid="`demo-focus-${s}`"
                :disabled="!store.isDemoMode.value"
                class="rounded-xl border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  store.isDemoMode.value && store.settings.value.demoFocusSeconds === s
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="handleUpdateDemoFocus(s)"
              >
                {{ s }} 秒
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-700">
              演示延后重提醒
              <span v-if="store.isDemoMode.value" data-testid="demo-snooze-current" class="text-amber-700">
                （当前：{{ store.settings.value.demoSnoozeSeconds }} 秒）
              </span>
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="s in [3, 5, 10]"
                :key="s"
                type="button"
                :data-testid="`demo-snooze-${s}`"
                :disabled="!store.isDemoMode.value"
                class="rounded-xl border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-45"
                :class="
                  store.isDemoMode.value && store.settings.value.demoSnoozeSeconds === s
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="handleUpdateDemoSnooze(s)"
              >
                {{ s }} 秒
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Data Isolation & Independent Reset Controls -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div class="flex items-center gap-2">
        <Database class="h-4 w-4 text-emerald-700" />
        <h2 class="text-sm font-bold text-slate-900">本地数据管理与独立重置</h2>
      </div>
      <p class="mt-1 text-xs text-slate-500">
        当前处于<strong>{{ store.isDemoMode.value ? '演示模式' : '正常模式' }}</strong>，共 {{ store.sessions.value.length }} 次专注记录、{{ store.reminders.value.length }} 条提醒记录、{{ store.activities.value.length }} 条微运动打卡。
      </p>

      <div class="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          data-testid="settings-reset-demo"
          class="flex items-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
          @click="handleResetDemo"
        >
          <RotateCcw class="h-4 w-4" />
          重置示例数据
        </button>

        <button
          type="button"
          data-testid="settings-clear-demo"
          class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          @click="handleClearDemo"
        >
          <Eraser class="h-4 w-4" />
          清空示例记录
        </button>

        <button
          type="button"
          data-testid="settings-clear-normal"
          class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          @click="handleClearNormal"
        >
          <Eraser class="h-4 w-4" />
          清空正常记录
        </button>

        <button
          type="button"
          data-testid="settings-reset-defaults"
          class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          @click="handleResetSettings"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          恢复当前模式默认时长
        </button>
      </div>

      <p class="mt-3.5 flex items-center gap-1.5 text-[11px] leading-relaxed text-slate-400">
        <ShieldCheck class="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        演示示例数据与你的个人记录相互独立存储；清空示例记录后，刷新页面也会保持空白，不会自动恢复；内置动作库不受清空或重置影响。
      </p>
    </section>
  </div>
</template>
