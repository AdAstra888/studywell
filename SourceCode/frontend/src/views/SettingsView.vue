<script setup lang="ts">
import { ref, watch } from 'vue'
import {
  PRESET_ACCENTS,
  appearance,
  normalizeHex,
  resetAppearanceToDefault,
  resolvedAppearance,
  selectCustomColor,
  selectPresetAccent,
  selectTone,
  setBgBrightness,
  tones,
  type AccentPreset,
  type ToneMode,
} from '@/utils/appearance'
import {
  RotateCcw,
  Eraser,
  Database,
  Sparkles,
  ShieldCheck,
  Lock,
  ArrowRightLeft,
  MessageSquare,
  Star,
  Send,
  Bell,
  Volume2,
  Palette,
  Sun,
} from 'lucide-vue-next'
import { toShanghaiDateKey, useStudyWellStore } from '@/store/studywellStore'
import { useToast } from '@/composables/useToast'
import { playReminderChime, unlockReminderAudio } from '@/utils/sound'

const store = useStudyWellStore()
const { showToast } = useToast()

const feedbackContent = ref('')
const feedbackRating = ref<number | null>(5)
const submittingFeedback = ref(false)
const hexInputText = ref(appearance.customHex)
const hexInputError = ref('')

watch(
  () => appearance.customHex,
  (nextHex) => {
    hexInputText.value = nextHex
    hexInputError.value = ''
  }
)

const handleSelectPreset = (key: AccentPreset) => {
  selectPresetAccent(key)
}

const handleColorPickerInput = (event: Event) => {
  const val = (event.target as HTMLInputElement).value
  hexInputText.value = val
  hexInputError.value = ''
  selectCustomColor(val)
}

const handleHexInput = (event: Event) => {
  const val = (event.target as HTMLInputElement).value
  hexInputText.value = val
  const norm = normalizeHex(val)
  if (norm && val.trim().replace(/^#/, '').length === 6) {
    hexInputError.value = ''
    selectCustomColor(norm)
  } else {
    hexInputError.value = ''
  }
}

const handleHexCommit = () => {
  const ok = selectCustomColor(hexInputText.value)
  if (!ok) {
    hexInputError.value = '请输入有效的六位色值，例如 #2563eb'
  } else {
    hexInputError.value = ''
  }
}

const handleSelectTone = (key: ToneMode) => {
  selectTone(key)
}

const handleBrightnessInput = (event: Event) => {
  const val = Number((event.target as HTMLInputElement).value)
  setBgBrightness(val)
}

const handleResetAppearance = () => {
  resetAppearanceToDefault()
  hexInputError.value = ''
  showToast('已恢复默认外观（奶油杏橙 · 浅色 · 标准亮度），时长设置与记录不受影响', 'info')
}

const handleSwitchMode = async (target: 'demo' | 'normal') => {
  if (store.isSwitchingMode.value || store.mode.value === target) return
  await store.setMode(target)
  if (store.mode.value !== target) return
  if (store.backendAvailable.value && store.backendDisconnected.value) return
  showToast(
    target === 'demo'
      ? `已切换至演示模式（专注 ${store.settings.value.demoFocusSeconds} 秒 / 延后 ${store.settings.value.demoSnoozeSeconds} 秒 / 微运动 5 秒）`
      : `已切换至正常模式（专注 ${store.settings.value.normalFocusMinutes} 分钟 / 延后 ${store.settings.value.normalSnoozeMinutes} 分钟）`,
    'info'
  )
}

const handleUpdateNormalFocus = async (minutes: number) => {
  if (store.isDemoMode.value) return
  const ok = await store.updateSettings({ normalFocusMinutes: minutes })
  if (ok) {
    showToast(`已保存正常模式单次专注时长：${minutes} 分钟`, 'success')
  }
}

const handleUpdateNormalSnooze = async (minutes: number) => {
  if (store.isDemoMode.value) return
  const ok = await store.updateSettings({ normalSnoozeMinutes: minutes })
  if (ok) {
    showToast(`已保存正常模式提醒延后时长：${minutes} 分钟`, 'success')
  }
}

const handleUpdateDemoFocus = async (seconds: number) => {
  if (!store.isDemoMode.value) return
  const ok = await store.updateSettings({ demoFocusSeconds: seconds })
  if (ok) {
    showToast(`已保存演示模式专注时长：${seconds} 秒`, 'success')
  }
}

const handleUpdateDemoSnooze = async (seconds: number) => {
  if (!store.isDemoMode.value) return
  const ok = await store.updateSettings({ demoSnoozeSeconds: seconds })
  if (ok) {
    showToast(`已保存演示模式延后时长：${seconds} 秒`, 'success')
  }
}

const handleToggleReminderEnabled = async () => {
  const nextVal = !store.settings.value.reminderEnabled
  const ok = await store.updateSettings({ reminderEnabled: nextVal })
  if (ok) {
    showToast(nextVal ? '已开启页面弹窗' : '已关闭页面弹窗', 'info')
  }
}

const handleToggleSoundEnabled = async () => {
  const nextVal = !store.settings.value.soundEnabled
  if (nextVal) {
    unlockReminderAudio()
  }
  const ok = await store.updateSettings({ soundEnabled: nextVal })
  if (ok) {
    showToast(nextVal ? '已开启提醒提示音' : '已关闭提醒提示音（保持静默）', 'info')
  }
}

const handlePreviewSound = () => {
  playReminderChime()
  showToast('已播放柔和提示音试听', 'info', 1800)
}

const handleResetDemo = async () => {
  const ok = await store.resetDemoDataOnly()
  if (ok) {
    showToast('已重置演示示例数据，你的正常模式记录与设置不受影响', 'success')
  }
}

const handleClearDemo = async () => {
  const ok = await store.clearModeDataOnly('demo')
  if (ok) {
    showToast('已清空演示示例记录，刷新页面也会保持空白，不会影响正常模式数据', 'warning')
  }
}

const handleClearNormal = async () => {
  const ok = await store.clearModeDataOnly('normal')
  if (ok) {
    showToast('已清空正常模式记录，演示示例数据不受影响', 'warning')
  }
}

const handleResetSettings = async () => {
  const ok = await store.resetCurrentModeSettingsOnly()
  if (ok) {
    showToast('已恢复当前模式的默认时长设置，已有记录不受影响', 'info')
  }
}

const handleSubmitFeedback = async () => {
  if (submittingFeedback.value) return
  const trimmed = feedbackContent.value.trim()
  if (!trimmed) {
    showToast('请先填写你的使用感受或建议', 'warning')
    return
  }
  submittingFeedback.value = true
  try {
    const saved = await store.addFeedback(trimmed, feedbackRating.value)
    if (saved) {
      feedbackContent.value = ''
      showToast('感谢反馈，你的意见已成功提交', 'success')
    }
  } finally {
    submittingFeedback.value = false
  }
}

const formatFeedbackTime = (iso: string) => {
  const datePart = toShanghaiDateKey(iso)
  const shanghaiMs = new Date(iso).getTime() + 8 * 60 * 60 * 1000
  const timePart = new Date(shanghaiMs).toISOString().slice(11, 16)
  return `${datePart} ${timePart}`
}
</script>

<template>
  <div class="space-y-5">
    <!-- Mode Switch & Isolation Explanation -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Sparkles class="h-5 w-5 text-emerald-700" />
          <h1 class="text-lg font-bold text-slate-900 sm:text-xl">模式切换与时长设置</h1>
        </div>
        <span
          v-if="store.backendChecked.value"
          data-testid="settings-persistence-mode"
          class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
          :class="
            store.backendAvailable.value
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-slate-200 bg-slate-50 text-slate-600'
          "
        >
          <Database class="h-3.5 w-3.5" />
          {{
            store.backendAvailable.value
              ? '后端持久化模式（数据实时保存到服务端数据库）'
              : '纯前端静态模式（仅保存在当前浏览器）'
          }}
        </span>
      </div>
      <p class="mt-1 text-xs leading-relaxed text-slate-500">
        演示示例数据与你的个人正常记录相互独立存储，切换、清空或重置互不干扰。为避免误操作，仅可编辑当前启用模式的参数。
      </p>

      <div class="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
          data-testid="settings-mode-card-demo"
          :disabled="store.isSwitchingMode.value"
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
          :disabled="store.isSwitchingMode.value"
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
              class="sw-brand-solid rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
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
            class="sw-brand-solid inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition"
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

    <section
      data-testid="appearance-section"
      class="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <Palette class="h-4 w-4 text-emerald-700" />
          <h2 class="text-sm font-bold text-slate-900">外观设置 · 保存在当前浏览器</h2>
        </div>
        <button
          type="button"
          data-testid="btn-reset-appearance"
          class="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
          @click="handleResetAppearance"
        >
          <RotateCcw class="h-3.5 w-3.5" />
          恢复默认外观
        </button>
      </div>
      <p class="mt-1 text-xs text-slate-500">
        可自由选择预设主题色或自定义主色，并调节浅色/深色与背景亮度；系统会自动保证文字对比度清晰可读。
      </p>

      <div class="mt-4 space-y-4 text-sm">
        <!-- Preset & Custom Accent Color -->
        <div class="space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-xs font-semibold text-slate-700">主题色（5 组精选预设与自定义）</p>
            <span class="font-mono text-[11px] font-semibold text-slate-500">
              当前主色 {{ resolvedAppearance.brandHex.toUpperCase() }}
            </span>
          </div>
          <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="group" aria-label="预设主题色">
            <button
              v-for="(meta, key) in PRESET_ACCENTS"
              :key="key"
              type="button"
              :data-testid="`appearance-preset-${key}`"
              :aria-pressed="appearance.colorMode === 'preset' && appearance.preset === key"
              class="inline-flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border px-3 py-2 text-left text-xs font-semibold transition"
              :class="
                appearance.colorMode === 'preset' && appearance.preset === key
                  ? 'sw-brand-solid border-slate-900/25 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              "
              @click="handleSelectPreset(key)"
            >
              <span class="flex min-w-0 items-center gap-2">
                <span
                  class="h-4 w-4 shrink-0 rounded-full border shadow-2xs"
                  :class="
                    appearance.colorMode === 'preset' && appearance.preset === key
                      ? 'border-current/40'
                      : 'border-slate-900/15'
                  "
                  :style="{ backgroundColor: meta.hex }"
                  aria-hidden="true"
                ></span>
                <span class="truncate">{{ meta.label }}</span>
              </span>
              <span
                v-if="meta.isDefault"
                class="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                :class="
                  appearance.colorMode === 'preset' && appearance.preset === key
                    ? 'bg-black/10'
                    : 'bg-emerald-50 text-emerald-800'
                "
              >
                默认
              </span>
            </button>
          </div>

          <div
            class="flex flex-wrap items-center gap-2.5 rounded-2xl border px-3 py-2"
            :class="
              appearance.colorMode === 'custom'
                ? 'border-emerald-500 bg-emerald-50/70'
                : 'border-slate-200 bg-slate-50/60'
            "
          >
            <label
              for="appearance-color-picker"
              class="text-xs font-semibold text-slate-700 whitespace-nowrap"
            >
              自定义颜色
            </label>
            <input
              id="appearance-color-picker"
              type="color"
              data-testid="appearance-color-picker"
              aria-label="选择自定义主题色"
              :value="appearance.customHex"
              class="h-11 w-11 shrink-0 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
              @input="handleColorPickerInput"
            />
            <input
              type="text"
              data-testid="appearance-hex-input"
              aria-label="输入十六进制色值"
              :value="hexInputText"
              maxlength="7"
              placeholder="#d98252"
              class="min-h-[44px] w-28 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-800 outline-none focus:border-emerald-500"
              @input="handleHexInput"
              @blur="handleHexCommit"
              @keydown.enter.prevent="handleHexCommit"
            />
            <span class="text-[11px] text-slate-500">
              支持取色器或 HEX 色值，极端色将自动保护文字对比度
            </span>
          </div>

          <p v-if="hexInputError" class="text-xs font-medium text-rose-600">
            {{ hexInputError }}
          </p>

          <div
            v-if="resolvedAppearance.wasAutoAdjusted"
            data-testid="appearance-contrast-note"
            class="flex flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900"
          >
            <span>已自动微调主色以确保文字清晰可读（对比度 ≥ 4.5:1）</span>
            <span class="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold">
              <span
                class="inline-block h-3.5 w-3.5 rounded-full border border-slate-300"
                :style="{ backgroundColor: resolvedAppearance.brandHex }"
                aria-hidden="true"
              ></span>
              按钮色 {{ resolvedAppearance.brandHex }}
            </span>
          </div>
        </div>

        <!-- Light / Dark Mode & Background Brightness -->
        <div class="grid grid-cols-1 gap-4 pt-1 md:grid-cols-2">
          <div>
            <p class="text-xs font-semibold text-slate-700">明暗模式</p>
            <div class="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="明暗模式">
              <button
                v-for="(name, key) in tones"
                :key="key"
                type="button"
                :data-testid="`appearance-tone-${key}`"
                :aria-pressed="appearance.lightness === key"
                class="min-h-[44px] min-w-[76px] rounded-xl border px-4 py-2 text-xs font-semibold transition"
                :class="
                  appearance.lightness === key
                    ? 'sw-brand-solid border-slate-900/20 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                "
                @click="handleSelectTone(key)"
              >
                {{ name }}
              </button>
            </div>
          </div>

          <div>
            <div class="flex items-center justify-between gap-2">
              <label
                for="appearance-brightness-slider"
                class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Sun class="h-3.5 w-3.5 text-emerald-700" />
                背景亮度微调
              </label>
              <span
                data-testid="appearance-brightness-value"
                class="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700"
              >
                {{ appearance.bgBrightness }}%
              </span>
            </div>
            <div class="mt-2 flex min-h-[44px] items-center">
              <input
                id="appearance-brightness-slider"
                type="range"
                min="0"
                max="100"
                step="5"
                data-testid="appearance-brightness-slider"
                :value="appearance.bgBrightness"
                class="appearance-slider h-11 w-full cursor-pointer"
                @input="handleBrightnessInput"
              />
            </div>
            <div class="flex items-center justify-between text-[11px] text-slate-500">
              <span>{{ appearance.lightness === 'dark' ? '更深邃 (0%)' : '较柔和 (0%)' }}</span>
              <span>标准 (50%)</span>
              <span>{{ appearance.lightness === 'dark' ? '较柔和 (100%)' : '较明亮 (100%)' }}</span>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- Shared Reminder & Sound Preferences -->
    <section
      data-testid="shared-preferences-section"
      class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs"
    >
      <div class="flex items-center gap-2">
        <Bell class="h-4 w-4 text-emerald-700" />
        <h2 class="text-sm font-bold text-slate-900">提醒方式</h2>
      </div>
      <p class="mt-1 text-xs text-slate-500">
        三种方式可单独开启。登录后弹窗与声音跨模式共享，系统通知仅保存在此浏览器的当前账号和模式。后台可能延迟，关页后无法送达，重新打开时会检查延后提醒。
      </p>

      <div class="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          data-testid="toggle-reminder-enabled" :aria-pressed="store.settings.value.reminderEnabled"
          class="flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition"
          :class="
            store.settings.value.reminderEnabled
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-slate-200 bg-slate-50/70'
          "
          @click="handleToggleReminderEnabled"
        >
          <div class="flex items-center gap-2.5">
            <Bell class="h-4 w-4 shrink-0 text-emerald-700" />
            <div>
              <p class="text-xs font-semibold text-slate-900">页面弹窗</p>
              <p class="text-[11px] text-slate-500">专注结束后弹出非阻塞柔和提醒</p>
            </div>
          </div>
          <span
            data-testid="reminder-enabled-state"
            class="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
            :class="
              store.settings.value.reminderEnabled
                ? 'sw-brand-solid'
                : 'bg-slate-200 text-slate-600'
            "
          >
            {{ store.settings.value.reminderEnabled ? '已开启' : '已关闭' }}
          </span>
        </button>

        <div
          class="flex items-center justify-between gap-2 rounded-2xl border px-4 py-3 transition"
          :class="
            store.settings.value.soundEnabled
              ? 'border-emerald-300 bg-emerald-50/70'
              : 'border-slate-200 bg-slate-50/70'
          "
        >
          <button
            type="button"
            data-testid="toggle-sound-enabled" :aria-pressed="store.settings.value.soundEnabled"
            class="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
            @click="handleToggleSoundEnabled"
          >
            <div class="flex min-w-0 items-center gap-2.5">
              <Volume2 class="h-4 w-4 shrink-0 text-emerald-700" />
              <div class="min-w-0">
                <p class="text-xs font-semibold text-slate-900">开启提醒提示音</p>
                <p class="text-[11px] text-slate-500">自习室静默环境可随时关闭提示音</p>
              </div>
            </div>
            <span
              data-testid="sound-enabled-state"
              class="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
              :class="
                store.settings.value.soundEnabled
                  ? 'sw-brand-solid'
                  : 'bg-slate-200 text-slate-600'
              "
            >
              {{ store.settings.value.soundEnabled ? '已开启' : '已关闭' }}
            </span>
          </button>

          <button
            type="button"
            data-testid="btn-preview-sound"
            class="shrink-0 rounded-xl border border-emerald-200 bg-white px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-emerald-800 transition hover:bg-emerald-50"
            @click="handlePreviewSound"
          >
            试听提示音
          </button>
        </div>
        <button type="button" data-testid="toggle-notifications"
          class="flex items-center justify-between gap-3 rounded-2xl border border-slate-300 px-4 py-3 text-left text-sm font-semibold text-slate-900 sm:col-span-2"
          :disabled="['unsupported','denied'].includes(store.permission.value)"
          :aria-pressed="store.notificationEnabled.value && store.permission.value === 'granted'"
          @click="store.toggleNotifications">
          系统通知
          <span class="text-xs text-slate-600" aria-live="polite">
            {{ store.permission.value === 'unsupported' ? '浏览器或当前连接不支持'
              : store.permission.value === 'denied' ? '权限被拒绝，请在站点设置中允许'
              : store.permission.value === 'default' ? '点击授权并开启'
              : store.notificationEnabled.value ? '已开启' : '已关闭' }}
          </span>
        </button>
      </div>
    </section>

    <!-- Data Isolation & Independent Reset Controls -->
    <section class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs">
      <div class="flex items-center gap-2">
        <Database class="h-4 w-4 text-emerald-700" />
        <h2 class="text-sm font-bold text-slate-900">数据管理与独立重置</h2>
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

    <!-- User Feedback Section -->
    <section
      data-testid="feedback-section"
      class="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs"
    >
      <div class="flex items-center gap-2">
        <MessageSquare class="h-4 w-4 text-emerald-700" />
        <h2 class="text-sm font-bold text-slate-900">使用反馈与建议</h2>
      </div>
      <p class="mt-1 text-xs text-slate-500">
        欢迎留下你的真实使用感受、微运动改进建议或遇到的问题（评分可选）
      </p>

      <form class="mt-4 space-y-3" @submit.prevent="handleSubmitFeedback">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-medium text-slate-600">满意度评分：</span>
          <div class="flex items-center gap-1">
            <button
              v-for="n in [1, 2, 3, 4, 5]"
              :key="n"
              type="button"
              :data-testid="`feedback-star-${n}`"
              class="rounded-lg p-1 transition hover:bg-amber-50"
              :aria-label="`${n} 星`"
              @click="feedbackRating = n"
            >
              <Star
                class="h-4 w-4"
                :class="
                  feedbackRating !== null && n <= feedbackRating
                    ? 'fill-amber-400 text-amber-400'
                    : 'text-slate-300'
                "
              />
            </button>
          </div>
          <button
            v-if="feedbackRating !== null"
            type="button"
            class="text-[11px] text-slate-400 hover:text-slate-600"
            @click="feedbackRating = null"
          >
            不填评分
          </button>
        </div>

        <textarea
          v-model="feedbackContent"
          data-testid="feedback-textarea"
          rows="3"
          maxlength="1000"
          placeholder="例如：柔和提醒节奏刚好，希望能增加更多宿舍久坐护腰动作..."
          class="w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500"
        ></textarea>

        <div class="flex items-center justify-between gap-2">
          <span class="text-[11px] text-slate-400">
            {{ feedbackContent.trim().length }} / 1000 字
          </span>
          <button
            type="submit"
            data-testid="btn-submit-feedback"
            :disabled="submittingFeedback"
            class="sw-brand-solid inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold transition disabled:opacity-60"
          >
            <Send class="h-3.5 w-3.5" />
            {{ submittingFeedback ? '提交中...' : '提交反馈' }}
          </button>
        </div>
      </form>

      <!-- Submitted Feedbacks List -->
      <div
        v-if="store.feedbacks.value.length > 0"
        data-testid="feedback-list"
        class="mt-5 space-y-2 border-t border-slate-100 pt-4"
      >
        <p class="text-xs font-semibold text-slate-700">
          已提交反馈（{{ store.feedbacks.value.length }}）
        </p>
        <div
          v-for="fb in store.feedbacks.value"
          :key="fb.id"
          data-testid="feedback-item"
          class="rounded-2xl border border-slate-100 bg-slate-50/80 px-3.5 py-2.5"
        >
          <div class="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            <span
              v-if="fb.rating !== null"
              class="inline-flex items-center gap-0.5 font-semibold text-amber-600"
            >
              <Star class="h-3 w-3 fill-amber-400 text-amber-400" />
              {{ fb.rating }} 分
            </span>
            <span>{{ formatFeedbackTime(fb.createdAt) }}</span>
          </div>
          <p class="mt-1 text-xs leading-relaxed text-slate-700">{{ fb.content }}</p>
        </div>
      </div>
    </section>
  </div>
</template>
