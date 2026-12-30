<script setup lang="ts">
import { CheckCircle2, Info, AlertTriangle } from 'lucide-vue-next'
import { useToast } from '@/composables/useToast'

const { toasts } = useToast()
</script>

<template>
  <div
    data-testid="toast-container"
    class="pointer-events-none select-none fixed right-3 bottom-20 left-3 z-50 flex flex-col items-center gap-2 sm:top-auto sm:right-auto sm:bottom-5 sm:left-5 sm:w-88 sm:items-start"
    aria-live="polite"
  >
    <TransitionGroup name="fade-slide">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :data-testid="`toast-${toast.tone}`"
        class="pointer-events-none select-none flex w-full items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs shadow-lg backdrop-blur-md sm:text-sm"
        :class="{
          'border-emerald-200 bg-emerald-50/95 text-emerald-950': toast.tone === 'success',
          'border-amber-200 bg-amber-50/95 text-amber-950': toast.tone === 'warning',
          'border-rose-200 bg-rose-50/95 text-rose-900': toast.tone === 'error',
          'border-slate-200 bg-white/95 text-slate-800': toast.tone === 'info',
        }"
      >
        <CheckCircle2
          v-if="toast.tone === 'success'"
          class="pointer-events-none mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
        />
        <AlertTriangle
          v-else-if="toast.tone === 'warning'"
          class="pointer-events-none mt-0.5 h-4 w-4 shrink-0 text-amber-600"
        />
        <AlertTriangle
          v-else-if="toast.tone === 'error'"
          class="pointer-events-none mt-0.5 h-4 w-4 shrink-0 text-rose-600"
        />
        <Info
          v-else
          class="pointer-events-none mt-0.5 h-4 w-4 shrink-0 text-sky-600"
        />
        <p class="pointer-events-none flex-1 leading-relaxed">{{ toast.message }}</p>
      </div>
    </TransitionGroup>
  </div>
</template>
