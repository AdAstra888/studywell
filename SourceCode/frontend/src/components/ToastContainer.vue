<script setup lang="ts">
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-vue-next'
import { useToast } from '@/composables/useToast'

const { toasts, dismissToast } = useToast()
</script>

<template>
  <div
    class="pointer-events-none fixed right-3 bottom-20 left-3 z-50 flex flex-col items-end gap-2 md:top-24 md:right-4 md:bottom-auto md:left-auto md:w-96"
    aria-live="polite"
  >
    <TransitionGroup name="fade-slide">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :data-testid="`toast-${toast.tone}`"
        class="pointer-events-auto flex w-full items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm shadow-lg backdrop-blur-md"
        :class="{
          'border-emerald-200 bg-emerald-50/95 text-emerald-950': toast.tone === 'success',
          'border-amber-200 bg-amber-50/95 text-amber-950': toast.tone === 'warning',
          'border-rose-200 bg-rose-50/95 text-rose-900': toast.tone === 'error',
          'border-slate-200 bg-white/95 text-slate-800': toast.tone === 'info',
        }"
      >
        <CheckCircle2 v-if="toast.tone === 'success'" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        <AlertTriangle v-else-if="toast.tone === 'warning'" class="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <AlertTriangle v-else-if="toast.tone === 'error'" class="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
        <Info v-else class="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
        <p class="flex-1 leading-relaxed">{{ toast.message }}</p>
        <button
          type="button"
          class="rounded-lg p-0.5 text-slate-400 transition hover:bg-black/5 hover:text-slate-600"
          aria-label="关闭提示"
          @click="dismissToast(toast.id)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
