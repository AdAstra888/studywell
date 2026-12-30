import { ref } from 'vue'

export type ToastTone = 'success' | 'info' | 'warning' | 'error'

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

const toasts = ref<ToastItem[]>([])
let seq = 1

export function useToast() {
  const showToast = (message: string, tone: ToastTone = 'info', durationMs = 2800) => {
    const id = seq++
    toasts.value.push({ id, message, tone })
    window.setTimeout(() => {
      toasts.value = toasts.value.filter((item) => item.id !== id)
    }, durationMs)
  }

  const dismissToast = (id: number) => {
    toasts.value = toasts.value.filter((item) => item.id !== id)
  }

  return {
    toasts,
    showToast,
    dismissToast,
  }
}
