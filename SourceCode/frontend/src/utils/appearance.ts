import { computed, reactive } from 'vue'

export type AccentPreset = 'green' | 'blue' | 'violet'
export type ColorMode = 'preset' | 'custom'
export type ToneMode = 'light' | 'dark'

export interface AppearanceState {
  colorMode: ColorMode
  preset: AccentPreset
  customHex: string
  lightness: ToneMode
  bgBrightness: number
}

export interface RGB {
  r: number
  g: number
  b: number
}

export interface HSL {
  h: number // 0..360
  s: number // 0..1
  l: number // 0..1
}

export interface ResolvedAppearanceTokens {
  rawHex: string
  brandHex: string
  brandTextHex: string
  emerald800Hex: string
  emerald900Hex: string
  tint50Hex: string
  tint100Hex: string
  tint200Hex: string
  surfaceHex: string
  cardHex: string
  slate50Hex: string
  slate100Hex: string
  slate200Hex: string
  slate300Hex: string
  chartAxisTextHex: string
  chartLegendTextHex: string
  chartLabelTextHex: string
  chartAxisLineHex: string
  chartSplitLineHex: string
  chartPieBorderHex: string
  chartLabelLineHex: string
  chartPrimaryLineHex: string
  chartBarHex: string
  wasAutoAdjusted: boolean
  buttonContrast: number
  textContrast: number
}

export const APPEARANCE_STORAGE_KEY = 'studywell.appearance'

export const PRESET_ACCENTS: Record<AccentPreset, { label: string; hex: string }> = {
  green: { label: '松绿', hex: '#20694f' },
  blue: { label: '海蓝', hex: '#245bb3' },
  violet: { label: '藤紫', hex: '#7044aa' },
}

export const accents: Record<AccentPreset, string> = {
  green: PRESET_ACCENTS.green.label,
  blue: PRESET_ACCENTS.blue.label,
  violet: PRESET_ACCENTS.violet.label,
}

export const tones: Record<ToneMode, string> = {
  light: '浅色',
  dark: '深色',
}

export const DEFAULT_APPEARANCE: AppearanceState = {
  colorMode: 'preset',
  preset: 'green',
  customHex: '#20694f',
  lightness: 'light',
  bgBrightness: 50,
}

const WHITE_RGB: RGB = { r: 255, g: 255, b: 255 }

// ---------------------------------------------------------------------------
// WCAG 2.1 Color Math & Contrast Utilities
// ---------------------------------------------------------------------------

export function normalizeHex(input: string): string | null {
  const cleaned = input.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toLowerCase()
    return `#${expanded}`
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toLowerCase()}`
  }
  return null
}

export function hexToRgb(hex: string): RGB {
  const norm = normalizeHex(hex) ?? '#20694f'
  return {
    r: parseInt(norm.slice(1, 3), 16),
    g: parseInt(norm.slice(3, 5), 16),
    b: parseInt(norm.slice(5, 7), 16),
  }
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)))
}

export function rgbToHex(rgb: RGB): string {
  const to2 = (n: number) => clampByte(n).toString(16).padStart(2, '0')
  return `#${to2(rgb.r)}${to2(rgb.g)}${to2(rgb.b)}`
}

export function mixRgb(a: RGB, b: RGB, weightA: number): RGB {
  const w = Math.max(0, Math.min(1, weightA))
  return {
    r: clampByte(a.r * w + b.r * (1 - w)),
    g: clampByte(a.g * w + b.g * (1 - w)),
    b: clampByte(a.b * w + b.b * (1 - w)),
  }
}

export function rgbToHsl(rgb: RGB): HSL {
  const r = rgb.r / 255
  const g = rgb.g / 255
  const b = rgb.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0)
        break
      case g:
        h = (b - r) / d + 2
        break
      default:
        h = (r - g) / d + 4
        break
    }
    h *= 60
  }
  return { h, s, l }
}

export function hslToRgb(hsl: HSL): RGB {
  const h = ((hsl.h % 360) + 360) % 360
  const s = Math.max(0, Math.min(1, hsl.s))
  const l = Math.max(0, Math.min(1, hsl.l))
  if (s === 0) {
    const v = clampByte(l * 255)
    return { r: v, g: v, b: v }
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hue2rgb = (tIn: number) => {
    let t = tIn
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  const hk = h / 360
  return {
    r: clampByte(hue2rgb(hk + 1 / 3) * 255),
    g: clampByte(hue2rgb(hk) * 255),
    b: clampByte(hue2rgb(hk - 1 / 3) * 255),
  }
}

function linearizeChannel(channel8Bit: number): number {
  const c = channel8Bit / 255
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}

export function relativeLuminance(rgb: RGB): number {
  return (
    0.2126 * linearizeChannel(rgb.r) +
    0.7152 * linearizeChannel(rgb.g) +
    0.0722 * linearizeChannel(rgb.b)
  )
}

export function contrastRatio(a: RGB, b: RGB): number {
  const la = relativeLuminance(a)
  const lb = relativeLuminance(b)
  const lighter = Math.max(la, lb)
  const darker = Math.min(la, lb)
  return (lighter + 0.05) / (darker + 0.05)
}

function minContrastAgainst(fg: RGB, backgrounds: RGB[]): number {
  let worst = Infinity
  for (const bg of backgrounds) {
    const ratio = contrastRatio(fg, bg)
    if (ratio < worst) worst = ratio
  }
  return worst
}

function adjustLightnessDarker(baseHsl: HSL, backgrounds: RGB[], targetRatio: number): RGB {
  const startRgb = hslToRgb(baseHsl)
  if (minContrastAgainst(startRgb, backgrounds) >= targetRatio) {
    return startRgb
  }
  let lo = 0
  let hi = baseHsl.l
  let best = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l: 0 })
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    const candidate = hslToRgb({ h: baseHsl.h, s: baseHsl.s, l: mid })
    if (minContrastAgainst(candidate, backgrounds) >= targetRatio) {
      best = candidate
      lo = mid
    } else {
      hi = mid
    }
  }
  return best
}

function adjustLightnessLighter(baseHsl: HSL, backgrounds: RGB[], targetRatio: number): RGB {
  const startRgb = hslToRgb(baseHsl)
  if (minContrastAgainst(startRgb, backgrounds) >= targetRatio) {
    return startRgb
  }
  let lo = baseHsl.l
  let hi = 1
  let best = hslToRgb({ h: baseHsl.h, s: Math.min(baseHsl.s, 0.85), l: 0.96 })
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    const sat = mid > 0.88 ? Math.min(baseHsl.s, 0.65) : baseHsl.s
    const candidate = hslToRgb({ h: baseHsl.h, s: sat, l: mid })
    if (minContrastAgainst(candidate, backgrounds) >= targetRatio) {
      best = candidate
      hi = mid
    } else {
      lo = mid
    }
  }
  return best
}

// ---------------------------------------------------------------------------
// Surface Palette Interpolation (bgBrightness 0..100, default 50)
// ---------------------------------------------------------------------------

interface SurfaceStop {
  surface: RGB
  card: RGB
  slate50: RGB
  slate100: RGB
  slate200: RGB
  slate300: RGB
}

const LIGHT_STOPS: [SurfaceStop, SurfaceStop, SurfaceStop] = [
  {
    surface: hexToRgb('#dde4e2'),
    card: hexToRgb('#edf1f0'),
    slate50: hexToRgb('#e3e9e7'),
    slate100: hexToRgb('#d6dfdc'),
    slate200: hexToRgb('#c4d0cc'),
    slate300: hexToRgb('#aebcb7'),
  },
  {
    surface: hexToRgb('#f4f7f6'),
    card: hexToRgb('#ffffff'),
    slate50: hexToRgb('#f8fafc'),
    slate100: hexToRgb('#f1f5f9'),
    slate200: hexToRgb('#e2e8f0'),
    slate300: hexToRgb('#cbd5e1'),
  },
  {
    surface: hexToRgb('#ffffff'),
    card: hexToRgb('#ffffff'),
    slate50: hexToRgb('#fafcfb'),
    slate100: hexToRgb('#f4f7f6'),
    slate200: hexToRgb('#e5ecea'),
    slate300: hexToRgb('#cedad6'),
  },
]

const DARK_STOPS: [SurfaceStop, SurfaceStop, SurfaceStop] = [
  {
    surface: hexToRgb('#070b12'),
    card: hexToRgb('#101826'),
    slate50: hexToRgb('#162133'),
    slate100: hexToRgb('#1d2b40'),
    slate200: hexToRgb('#2a3b54'),
    slate300: hexToRgb('#445873'),
  },
  {
    surface: hexToRgb('#101722'),
    card: hexToRgb('#1b2737'),
    slate50: hexToRgb('#223245'),
    slate100: hexToRgb('#293b50'),
    slate200: hexToRgb('#364a62'),
    slate300: hexToRgb('#52657e'),
  },
  {
    surface: hexToRgb('#1c2635'),
    card: hexToRgb('#263447'),
    slate50: hexToRgb('#2d3d52'),
    slate100: hexToRgb('#34475e'),
    slate200: hexToRgb('#445973'),
    slate300: hexToRgb('#607590'),
  },
]

function interpolateSurface(toneMode: ToneMode, brightness: number): SurfaceStop {
  const clamped = Math.max(0, Math.min(100, Math.round(brightness)))
  const stops = toneMode === 'dark' ? DARK_STOPS : LIGHT_STOPS
  const [low, mid, high] = stops
  const from = clamped <= 50 ? low : mid
  const to = clamped <= 50 ? mid : high
  const t = clamped <= 50 ? clamped / 50 : (clamped - 50) / 50
  return {
    surface: mixRgb(to.surface, from.surface, t),
    card: mixRgb(to.card, from.card, t),
    slate50: mixRgb(to.slate50, from.slate50, t),
    slate100: mixRgb(to.slate100, from.slate100, t),
    slate200: mixRgb(to.slate200, from.slate200, t),
    slate300: mixRgb(to.slate300, from.slate300, t),
  }
}

export function resolveAppearanceTokens(state: AppearanceState): ResolvedAppearanceTokens {
  const rawHex =
    state.colorMode === 'custom'
      ? normalizeHex(state.customHex) ?? PRESET_ACCENTS[state.preset].hex
      : PRESET_ACCENTS[state.preset].hex
  const rawRgb = hexToRgb(rawHex)
  const rawHsl = rgbToHsl(rawRgb)
  const surfaces = interpolateSurface(state.lightness, state.bgBrightness)

  let brandRgb: RGB
  let tint50Rgb: RGB
  let tint100Rgb: RGB
  let tint200Rgb: RGB
  let brandTextRgb: RGB
  let emerald800Rgb: RGB
  let emerald900Rgb: RGB

  if (state.lightness === 'light') {
    // Button background must maintain >= 4.8:1 with pure white text
    brandRgb = adjustLightnessDarker(rawHsl, [WHITE_RGB], 4.8)
    tint50Rgb = mixRgb(brandRgb, surfaces.card, 0.08)
    tint100Rgb = mixRgb(brandRgb, surfaces.card, 0.14)
    tint200Rgb = mixRgb(brandRgb, surfaces.card, 0.26)

    const lightTextBgs = [
      surfaces.surface,
      surfaces.card,
      surfaces.slate50,
      surfaces.slate100,
      tint50Rgb,
      tint100Rgb,
    ]
    brandTextRgb = adjustLightnessDarker(rawHsl, lightTextBgs, 4.8)
    emerald800Rgb = adjustLightnessDarker(rawHsl, lightTextBgs, 6.0)
    emerald900Rgb = adjustLightnessDarker(rawHsl, lightTextBgs, 7.6)
  } else {
    // Dark mode button background: white text >= 4.7:1, and lift pure near-black slightly so buttons stay clearly distinguishable
    let darkButtonHsl = { ...rawHsl }
    if (relativeLuminance(rawRgb) < 0.045) {
      darkButtonHsl = {
        h: rawHsl.s < 0.05 ? 215 : rawHsl.h,
        s: rawHsl.s < 0.05 ? 0.2 : Math.min(rawHsl.s, 0.55),
        l: 0.3,
      }
    }
    brandRgb = adjustLightnessDarker(darkButtonHsl, [WHITE_RGB], 4.7)

    // Keep dark tints dark so light accent text always achieves >= 5.2:1
    tint50Rgb = mixRgb(brandRgb, surfaces.surface, 0.18)
    tint100Rgb = mixRgb(brandRgb, surfaces.surface, 0.26)
    tint200Rgb = mixRgb(brandRgb, surfaces.card, 0.42)

    const darkTextBgs = [
      surfaces.surface,
      surfaces.card,
      surfaces.slate50,
      surfaces.slate100,
      tint50Rgb,
      tint100Rgb,
    ]
    brandTextRgb = adjustLightnessLighter(rawHsl, darkTextBgs, 5.2)
    emerald800Rgb = adjustLightnessLighter(rawHsl, darkTextBgs, 6.6)
    emerald900Rgb = adjustLightnessLighter(rawHsl, darkTextBgs, 8.2)
  }

  const buttonContrast = Number(contrastRatio(brandRgb, WHITE_RGB).toFixed(2))
  const textContrast = Number(
    minContrastAgainst(brandTextRgb, [
      surfaces.surface,
      surfaces.card,
      surfaces.slate50,
      surfaces.slate100,
      tint50Rgb,
      tint100Rgb,
    ]).toFixed(2)
  )

  const rawButtonRatio = contrastRatio(rawRgb, WHITE_RGB)
  const rawSurfaceRatio = minContrastAgainst(rawRgb, [
    surfaces.surface,
    surfaces.card,
    surfaces.slate100,
  ])
  const wasAutoAdjusted =
    state.colorMode === 'custom' &&
    (rawButtonRatio < 4.5 ||
      rawSurfaceRatio < 4.5 ||
      rgbToHex(brandRgb) !== rawHex ||
      (state.lightness === 'dark' && relativeLuminance(rawRgb) < 0.045))

  const isDark = state.lightness === 'dark'
  const chartAxisTextHex = isDark ? '#d0dfed' : '#334155'
  const chartLegendTextHex = isDark ? '#e4edf6' : '#1e293b'
  const chartLabelTextHex = isDark ? '#eef4fb' : '#1e293b'
  const chartAxisLineHex = isDark ? '#64748b' : '#94a3b8'
  const chartSplitLineHex = isDark ? '#364a62' : '#cbd5e1'
  const chartPieBorderHex = rgbToHex(surfaces.card)
  const chartLabelLineHex = isDark ? '#94a3b8' : '#64748b'
  const chartPrimaryLineHex = isDark ? rgbToHex(brandTextRgb) : rgbToHex(brandRgb)
  const chartBarHex = isDark
    ? rgbToHex(mixRgb(brandTextRgb, surfaces.card, 0.45))
    : rgbToHex(mixRgb(brandRgb, surfaces.card, 0.42))

  return {
    rawHex,
    brandHex: rgbToHex(brandRgb),
    brandTextHex: rgbToHex(brandTextRgb),
    emerald800Hex: rgbToHex(emerald800Rgb),
    emerald900Hex: rgbToHex(emerald900Rgb),
    tint50Hex: rgbToHex(tint50Rgb),
    tint100Hex: rgbToHex(tint100Rgb),
    tint200Hex: rgbToHex(tint200Rgb),
    surfaceHex: rgbToHex(surfaces.surface),
    cardHex: rgbToHex(surfaces.card),
    slate50Hex: rgbToHex(surfaces.slate50),
    slate100Hex: rgbToHex(surfaces.slate100),
    slate200Hex: rgbToHex(surfaces.slate200),
    slate300Hex: rgbToHex(surfaces.slate300),
    chartAxisTextHex,
    chartLegendTextHex,
    chartLabelTextHex,
    chartAxisLineHex,
    chartSplitLineHex,
    chartPieBorderHex,
    chartLabelLineHex,
    chartPrimaryLineHex,
    chartBarHex,
    wasAutoAdjusted,
    buttonContrast,
    textContrast,
  }
}

// ---------------------------------------------------------------------------
// Reactive Singleton State + DOM Application + Persistence
// ---------------------------------------------------------------------------

export const appearance = reactive<AppearanceState>({ ...DEFAULT_APPEARANCE })

export const resolvedAppearance = computed<ResolvedAppearanceTokens>(() =>
  resolveAppearanceTokens(appearance)
)

export const accent = computed<AccentPreset>(() => appearance.preset)
export const tone = computed<ToneMode>(() => appearance.lightness)

function persistAppearance(): void {
  try {
    const payload: AppearanceState = {
      colorMode: appearance.colorMode,
      preset: appearance.preset,
      customHex: appearance.customHex,
      lightness: appearance.lightness,
      bgBrightness: appearance.bgBrightness,
    }
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // In restricted storage environments keep appearance in memory for this visit
  }
}

export function applyAppearanceToDocument(): ResolvedAppearanceTokens {
  const tokens = resolveAppearanceTokens(appearance)
  if (typeof document === 'undefined') return tokens

  const root = document.documentElement
  root.dataset.accent = appearance.colorMode === 'custom' ? 'custom' : appearance.preset
  root.dataset.tone = appearance.lightness
  root.dataset.bgBrightness = String(appearance.bgBrightness)

  const s = root.style
  s.setProperty('--brand', tokens.brandHex)
  s.setProperty('--brand-text', tokens.brandTextHex)
  s.setProperty('--surface', tokens.surfaceHex)
  s.setProperty('--color-white', tokens.cardHex)
  s.setProperty('--color-slate-50', tokens.slate50Hex)
  s.setProperty('--color-slate-100', tokens.slate100Hex)
  s.setProperty('--color-slate-200', tokens.slate200Hex)
  s.setProperty('--color-slate-300', tokens.slate300Hex)

  s.setProperty('--color-emerald-50', tokens.tint50Hex)
  s.setProperty('--color-emerald-100', tokens.tint100Hex)
  s.setProperty('--color-emerald-200', tokens.tint200Hex)
  s.setProperty('--color-emerald-500', appearance.lightness === 'dark' ? tokens.brandTextHex : tokens.brandHex)
  s.setProperty('--color-emerald-600', tokens.brandTextHex)
  s.setProperty('--color-emerald-700', tokens.brandTextHex)
  s.setProperty('--color-emerald-800', tokens.emerald800Hex)
  s.setProperty('--color-emerald-900', tokens.emerald900Hex)

  if (appearance.lightness === 'dark') {
    s.setProperty('--color-slate-400', '#b8cadc')
    s.setProperty('--color-slate-500', '#c4d5e5')
    s.setProperty('--color-slate-600', '#d0dfed')
    s.setProperty('--color-slate-700', '#dce8f4')
    s.setProperty('--color-slate-800', '#eaf2fa')
    s.setProperty('--color-slate-900', '#f8fbff')
    s.setProperty('--color-amber-500', '#aa5007')
    s.setProperty('--color-amber-600', '#984307')
    s.setProperty('--color-amber-700', '#ffdb9a')
    s.setProperty('--color-rose-600', '#be123c')
    s.setProperty('--color-emerald-950', '#f0fff9')
    s.setProperty('--color-amber-950', '#fff4d4')
  } else {
    s.setProperty('--color-slate-400', '#475569')
    s.setProperty('--color-slate-500', '#3f4e63')
    s.setProperty('--color-slate-600', '#334155')
    s.setProperty('--color-slate-700', '#1e293b')
    s.setProperty('--color-slate-800', '#0f172a')
    s.setProperty('--color-slate-900', '#090f1d')
    s.setProperty('--color-amber-500', '#aa5007')
    s.setProperty('--color-amber-600', '#984307')
    s.setProperty('--color-amber-700', '#92400e')
    s.setProperty('--color-rose-600', '#be123c')
    s.setProperty('--color-emerald-950', '#052e16')
    s.setProperty('--color-amber-950', '#451a03')
  }

  return tokens
}

export function selectPresetAccent(preset: AccentPreset): void {
  appearance.colorMode = 'preset'
  appearance.preset = preset
  appearance.customHex = PRESET_ACCENTS[preset].hex
  applyAppearanceToDocument()
  persistAppearance()
}

export function selectCustomColor(hexInput: string): boolean {
  const normalized = normalizeHex(hexInput)
  if (!normalized) return false
  appearance.colorMode = 'custom'
  appearance.customHex = normalized
  applyAppearanceToDocument()
  persistAppearance()
  return true
}

export function selectTone(lightness: ToneMode): void {
  appearance.lightness = lightness
  applyAppearanceToDocument()
  persistAppearance()
}

export function setBgBrightness(value: number): void {
  const safe = Math.max(0, Math.min(100, Math.round(Number(value))))
  if (Number.isNaN(safe)) return
  appearance.bgBrightness = safe
  applyAppearanceToDocument()
  persistAppearance()
}

export function selectTheme(color: AccentPreset, lightness: ToneMode): void {
  appearance.colorMode = 'preset'
  appearance.preset = color
  appearance.customHex = PRESET_ACCENTS[color].hex
  appearance.lightness = lightness
  applyAppearanceToDocument()
  persistAppearance()
}

export function resetAppearanceToDefault(): void {
  appearance.colorMode = DEFAULT_APPEARANCE.colorMode
  appearance.preset = DEFAULT_APPEARANCE.preset
  appearance.customHex = DEFAULT_APPEARANCE.customHex
  appearance.lightness = DEFAULT_APPEARANCE.lightness
  appearance.bgBrightness = DEFAULT_APPEARANCE.bgBrightness
  applyAppearanceToDocument()
  persistAppearance()
}

function hydrateAppearanceFromStorage(): void {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as Partial<AppearanceState & { color?: string }>
    if (saved.preset && saved.preset in PRESET_ACCENTS) {
      appearance.preset = saved.preset
    } else if (saved.color && saved.color in PRESET_ACCENTS) {
      appearance.preset = saved.color as AccentPreset
    }
    if (saved.colorMode === 'custom' || saved.colorMode === 'preset') {
      appearance.colorMode = saved.colorMode
    }
    const normHex = typeof saved.customHex === 'string' ? normalizeHex(saved.customHex) : null
    if (normHex) {
      appearance.customHex = normHex
    } else {
      appearance.customHex = PRESET_ACCENTS[appearance.preset].hex
    }
    if (saved.lightness === 'light' || saved.lightness === 'dark') {
      appearance.lightness = saved.lightness
    }
    if (typeof saved.bgBrightness === 'number' && Number.isFinite(saved.bgBrightness)) {
      appearance.bgBrightness = Math.max(0, Math.min(100, Math.round(saved.bgBrightness)))
    }
  } catch {
    // Keep defaults when storage is unavailable or corrupted
  }
}

hydrateAppearanceFromStorage()
applyAppearanceToDocument()
