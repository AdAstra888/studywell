import { ref } from 'vue'

export const accents = { green: '松绿', blue: '海蓝', violet: '藤紫' }
export const tones = { light: '浅色', dark: '深色' }
export const accent = ref<keyof typeof accents>('green')
export const tone = ref<keyof typeof tones>('light')

function apply() {
  document.documentElement.dataset.accent = accent.value
  document.documentElement.dataset.tone = tone.value
}

export function selectTheme(color: keyof typeof accents, lightness: keyof typeof tones) {
  accent.value = color
  tone.value = lightness
  apply()
  try {
    localStorage.setItem('studywell.appearance', JSON.stringify({ color, lightness }))
  } catch { /* In private browsing the theme remains available for this visit. */ }
}

try {
  const saved = JSON.parse(localStorage.getItem('studywell.appearance') || '{}')
  if (Object.keys(accents).includes(saved.color)) accent.value = saved.color
  if (Object.keys(tones).includes(saved.lightness)) tone.value = saved.lightness
} catch { /* Keep defaults when storage is unavailable. */ }
apply()
