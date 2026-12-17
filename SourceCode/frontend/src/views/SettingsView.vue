<script setup lang="ts">
import { RotateCcw, Eraser, Database, Sparkles, ShieldCheck } from 'lucide-vue-next'
import { useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'

const store = useStudyWellStore()
const { showToast } = useToast()

const handleSwitchMode = (target: 'demo' | 'normal') => {
  store.setMode(target)
  showToast(
    target === 'demo'
      ? '已切换至演示模式（专注 10 秒 / 延后 5 秒 / 微运动 5 秒，独立存储）'
      : '已切换至正常模式（专注 45 分钟 / 延后 5 分钟，与示例数据完全隔离）',
    'info'
  )
}

const handleResetDemo = () => {
  store.resetDemoDataOnly()
  showToast('已重置演示示例数据（studywell_demo_v1_*），正常模式记录与设置不受影响', 'success')
}

const handleClearDemo = () => {
  store.clearModeDataOnly('demo')
  showToast('已清空演示示例数据（写入 [] 持久化，刷新后保持空态），正常模式不受影响', 'warning')
}

const handleClearNormal = () => {
  store.clearModeDataOnly('normal')
  showToast('已清空正常模式记录（studywell_user_v1_*），演示模式示例数据不受影响', 'warning')
}

const handleResetSettings = () => {
  store.resetCurrentModeSettingsOnly()
  showToast('已恢复当前模式默认时长与提醒设置（已有记录不受影响）', 'info')
}
</script>

<template>
  <div class="space-y-5">
    <!-- Mode Switch & Isolation Explanation -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div class="flex items-center gap-2">
        <Sparkles class="h-5 w-5 text-emerald-700" />
        <h1 class="text-lg font-bold text-slate-900 sm:text-xl">模式切换、节奏参数与存储隔离</h1>
      </div>
      <p class="mt-1 text-xs leading-relaxed text-slate-500">
        演示模式与正常模式通过独立前缀彻底隔离，重置或清空任一模式均不会影响另一模式的数据与设置。
      </p>

      <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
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
            专注 {{ store.settings.value.demoFocusSeconds }} 秒、延后 {{ store.settings.value.demoSnoozeSeconds }} 秒、微运动 5 秒，内置近 7 天饱满示例数据（初始基准达标率 66.7%）。
          </p>
          <p class="mt-2 font-mono text-[11px] text-amber-800">存储前缀：studywell_demo_v1_*</p>
        </button>

        <button
          type="button"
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
            专注 {{ store.settings.value.normalFocusMinutes }} 分钟、延后 {{ store.settings.value.normalSnoozeMinutes }} 分钟、微运动按标准时长（20~60 秒），记录初始为空。
          </p>
          <p class="mt-2 font-mono text-[11px] text-emerald-800">存储前缀：studywell_user_v1_*</p>
        </button>
      </div>
    </section>

    <!-- Duration Configuration -->
    <section class="grid grid-cols-1 gap-5 md:grid-cols-2">
      <!-- Normal Mode Timing -->
      <div class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h2 class="text-sm font-bold text-slate-900">正常模式参数（单位：分钟）</h2>
        <p class="mt-0.5 text-xs text-slate-500">切回正常模式时保留真实自习时长</p>

        <div class="mt-4 space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-700">
              单次专注时长（当前：{{ store.settings.value.normalFocusMinutes }} 分钟）
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="m in [25, 45, 60]"
                :key="m"
                type="button"
                class="rounded-xl border px-3.5 py-1.5 text-xs font-medium transition"
                :class="
                  store.settings.value.normalFocusMinutes === m
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="store.updateSettings({ normalFocusMinutes: m })"
              >
                {{ m }} 分钟
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-700">
              提醒延后时长（当前：{{ store.settings.value.normalSnoozeMinutes }} 分钟）
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="m in [3, 5, 10]"
                :key="m"
                type="button"
                class="rounded-xl border px-3.5 py-1.5 text-xs font-medium transition"
                :class="
                  store.settings.value.normalSnoozeMinutes === m
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="store.updateSettings({ normalSnoozeMinutes: m })"
              >
                {{ m }} 分钟
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Demo Mode Acceleration Timing -->
      <div class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
        <h2 class="text-sm font-bold text-slate-900">演示模式加速参数（单位：秒）</h2>
        <p class="mt-0.5 text-xs text-slate-500">仅在演示模式下生效，加速专注与延后复弹</p>

        <div class="mt-4 space-y-4">
          <div>
            <label class="block text-xs font-medium text-slate-700">
              演示专注时长（当前：{{ store.settings.value.demoFocusSeconds }} 秒）
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="s in [5, 10, 15, 30]"
                :key="s"
                type="button"
                class="rounded-xl border px-3 py-1.5 text-xs font-medium transition"
                :class="
                  store.settings.value.demoFocusSeconds === s
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="store.updateSettings({ demoFocusSeconds: s })"
              >
                {{ s }} 秒
              </button>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-slate-700">
              演示延后重提醒（当前：{{ store.settings.value.demoSnoozeSeconds }} 秒）
            </label>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
                v-for="s in [3, 5, 10]"
                :key="s"
                type="button"
                class="rounded-xl border px-3 py-1.5 text-xs font-medium transition"
                :class="
                  store.settings.value.demoSnoozeSeconds === s
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                "
                @click="store.updateSettings({ demoSnoozeSeconds: s })"
              >
                {{ s }} 秒
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Data Isolation & Independent Reset Controls (§5.4) -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div class="flex items-center gap-2">
        <Database class="h-4 w-4 text-emerald-700" />
        <h2 class="text-sm font-bold text-slate-900">本地数据管理与独立重置</h2>
      </div>
      <p class="mt-1 text-xs text-slate-500">
        当前模式：<strong>{{ store.isDemoMode.value ? '演示模式（studywell_demo_v1_*）' : '正常模式（studywell_user_v1_*）' }}</strong>，共 {{ store.sessions.value.length }} 条专注会话、{{ store.reminders.value.length }} 条提醒日志、{{ store.activities.value.length }} 条活动记录。
      </p>

      <div class="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          data-testid="settings-reset-demo"
          class="flex items-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
          @click="handleResetDemo"
        >
          <RotateCcw class="h-4 w-4" />
          重置示例数据（仅 demo）
        </button>

        <button
          type="button"
          data-testid="settings-clear-demo"
          class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          @click="handleClearDemo"
        >
          <Eraser class="h-4 w-4" />
          清空示例数据（仅 demo）
        </button>

        <button
          type="button"
          data-testid="settings-clear-normal"
          class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          @click="handleClearNormal"
        >
          <Eraser class="h-4 w-4" />
          清空正常记录（仅 normal）
        </button>

        <button
          type="button"
          data-testid="settings-reset-defaults"
          class="flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
          @click="handleResetSettings"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          恢复当前模式默认设置
        </button>
      </div>

      <p class="mt-3.5 flex items-center gap-1.5 text-[11px] text-slate-400">
        <ShieldCheck class="h-3.5 w-3.5 text-emerald-600" />
        清空操作会显式持久化空数组 []，刷新页面不会误判为未初始化而回填示例数据；内置动作库不受数据重置影响。
      </p>
    </section>
  </div>
</template>
