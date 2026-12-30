import { computed, reactive } from 'vue'

export type AccentPreset = 'apricot' | 'mistBlue' | 'taroPurple' | 'dustyRose' | 'teal'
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
  brandFgHex: string
  brandHoverHex: string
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
  pauseBgHex: string
  pauseFgHex: string
  chartAxisTextHex: string
  chartLegendTextHex: string
  chartLabelTextHex: string
  chartAxisLineHex: string
  chartSplitLineHex: string
  chartPieBorderHex: string
  chartLabelLineHex: string
  chartPrimaryLineHex: string
  chartBarHex: string
  chartSkipLineHex: string
  wasAutoAdjusted: boolean
  buttonContrast: number
  textContrast: number
}

export const APPEARANCE_STORAGE_KEY = 'studywell.appearance'

export interface PresetAccentMeta {
  label: string
  hex: string
  fgHex: string
  isDefault?: boolean
}

export const PRESET_ACCENTS: Record<AccentPreset, PresetAccentMeta> = {
  apricot: { label: '奶油杏橙', hex: '#d98252', fgHex: '#24140b', isDefault: true },
  mistBlue: { label: '雾霾蓝', hex: '#6489b5', fgHex: '#0d1724' },
  taroPurple: { label: '芋泥紫', hex: '#9680bc', fgHex: '#191026' },
  dustyRose: { label: '干枯玫瑰', hex: '#c77d8d', fgHex: '#241016' },
  teal: { label: '松石绿', hex: '#397d69', fgHex: '#ffffff' },
}

const LEGACY_PRESET_MAP: Record<string, AccentPreset> = {
  green: 'teal',
  blue: 'mistBlue',
  violet: 'taroPurple',
}

export const accents: Record<AccentPreset, string> = {
  apricot: PRESET_ACCENTS.apricot.label,
  mistBlue: PRESET_ACCENTS.mistBlue.label,
  taroPurple: PRESET_ACCENTS.taroPurple.label,
  dustyRose: PRESET_ACCENTS.dustyRose.label,
  teal: PRESET_ACCENTS.teal.label,
}

export const tones: Record<ToneMode, string> = {
  light: '浅色',
  dark: '深色',
}

export const DEFAULT_APPEARANCE: AppearanceState = {
  colorMode: 'preset',
  preset: 'apricot',
  customHex: PRESET_ACCENTS.apricot.hex,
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
  const norm = normalizeHex(hex) ?? PRESET_ACCENTS.apricot.hex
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

function makeHarmonizedDarkInk(hsl: HSL): RGB {
  // Deep ink with subtle hue harmony (luminance <= 0.009)
  return hslToRgb({
    h: hsl.h,
    s: hsl.s < 0.08 ? 0.06 : Math.min(0.55, Math.max(0.28, hsl.s * 0.72)),
    l: 0.085,
  })
}

// ---------------------------------------------------------------------------
// Surface Palette Interpolation (bgBrightness 0..100, default 50)
// Warm cream stationery paper in light mode; low-glare slate in dark mode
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
    surface: hexToRgb('#ebe5dc'),
    card: hexToRgb('#f6f2eb'),
    slate50: hexToRgb('#eee8df'),
    slate100: hexToRgb('#e3dcd1'),
    slate200: hexToRgb('#d3cabd'),
    slate300: hexToRgb('#bfb4a4'),
  },
  {
    surface: hexToRgb('#f8f5ef'),
    card: hexToRgb('#ffffff'),
    slate50: hexToRgb('#fbf9f5'),
    slate100: hexToRgb('#f3eee6'),
    slate200: hexToRgb('#e5ded3'),
    slate300: hexToRgb('#cfc6b8'),
  },
  {
    surface: hexToRgb('#ffffff'),
    card: hexToRgb('#ffffff'),
    slate50: hexToRgb('#fcfbf8'),
    slate100: hexToRgb('#f6f2ec'),
    slate200: hexToRgb('#eae4db'),
    slate300: hexToRgb('#d6cec2'),
  },
]

const DARK_STOPS: [SurfaceStop, SurfaceStop, SurfaceStop] = [
  {
    surface: hexToRgb('#0a0f16'),
    card: hexToRgb('#121a24'),
    slate50: hexToRgb('#17212e'),
    slate100: hexToRgb('#1e2a3a'),
    slate200: hexToRgb('#2c3b4f'),
    slate300: hexToRgb('#465870'),
  },
  {
    surface: hexToRgb('#121923'),
    card: hexToRgb('#1a2432'),
    slate50: hexToRgb('#212e3f'),
    slate100: hexToRgb('#28374b'),
    slate200: hexToRgb('#35465d'),
    slate300: hexToRgb('#50647d'),
  },
  {
    surface: hexToRgb('#1c2635'),
    card: hexToRgb('#253345'),
    slate50: hexToRgb('#2c3b50'),
    slate100: hexToRgb('#34465d'),
    slate200: hexToRgb('#435771'),
    slate300: hexToRgb('#5e738e'),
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

function resolveBrandButtonPair(
  state: AppearanceState,
  rawHex: string,
  rawRgb: RGB,
  rawHsl: HSL
): { brandRgb: RGB; brandFgRgb: RGB; brandHoverRgb: RGB; adjusted: boolean } {
  if (state.colorMode === 'preset') {
    const presetMeta = PRESET_ACCENTS[state.preset]
    const brandRgb = hexToRgb(presetMeta.hex)
    const brandFgRgb = hexToRgb(presetMeta.fgHex)
    const fgIsWhite = presetMeta.fgHex.toLowerCase() === '#ffffff'
    const hoverHsl = rgbToHsl(brandRgb)
    const brandHoverRgb = fgIsWhite
      ? adjustLightnessDarker(
          { h: hoverHsl.h, s: hoverHsl.s, l: Math.max(0.16, hoverHsl.l - 0.05) },
          [brandFgRgb],
          4.7
        )
      : adjustLightnessLighter(
          { h: hoverHsl.h, s: hoverHsl.s, l: Math.max(0.35, hoverHsl.l - 0.04) },
          [brandFgRgb],
          4.7
        )
    return { brandRgb, brandFgRgb, brandHoverRgb, adjusted: false }
  }

  // Custom color mode: preserve user hue & vibrancy while strictly guaranteeing >= 4.7:1 button contrast
  // and preventing invisible near-white buttons on light surfaces or near-black buttons on dark surfaces.
  let workingHsl = { ...rawHsl }
  let adjusted = false

  if (state.lightness === 'light' && relativeLuminance(rawRgb) > 0.84) {
    workingHsl = {
      h: rawHsl.h,
      s: rawHsl.s < 0.06 ? 0.12 : rawHsl.s,
      l: 0.78,
    }
    adjusted = true
  } else if (state.lightness === 'dark' && relativeLuminance(rawRgb) < 0.045) {
    workingHsl = {
      h: rawHsl.s < 0.05 ? 25 : rawHsl.h,
      s: rawHsl.s < 0.05 ? 0.24 : Math.min(rawHsl.s, 0.6),
      l: 0.3,
    }
    adjusted = true
  }

  const workingRgb = hslToRgb(workingHsl)
  const darkInkRgb = makeHarmonizedDarkInk(workingHsl)
  const whiteRatio = contrastRatio(workingRgb, WHITE_RGB)
  const darkRatio = contrastRatio(workingRgb, darkInkRgb)

  let brandRgb = workingRgb
  let brandFgRgb = WHITE_RGB

  if (whiteRatio >= 4.75) {
    brandFgRgb = WHITE_RGB
  } else if (darkRatio >= 4.8) {
    brandFgRgb = darkInkRgb
  } else {
    // Mid-luminance twilight zone: nudge toward whichever direction needs smaller lightness delta
    const darkerCandidate = adjustLightnessDarker(workingHsl, [WHITE_RGB], 4.85)
    const lighterCandidate = adjustLightnessLighter(workingHsl, [darkInkRgb], 4.85)
    const deltaDark = Math.abs(rgbToHsl(darkerCandidate).l - workingHsl.l)
    const deltaLight = Math.abs(rgbToHsl(lighterCandidate).l - workingHsl.l)
    if (deltaLight <= deltaDark) {
      brandRgb = lighterCandidate
      brandFgRgb = darkInkRgb
    } else {
      brandRgb = darkerCandidate
      brandFgRgb = WHITE_RGB
    }
    adjusted = true
  }

  if (rgbToHex(brandRgb) !== rawHex) {
    adjusted = true
  }

  const finalHsl = rgbToHsl(brandRgb)
  const brandHoverRgb =
    brandFgRgb === WHITE_RGB
      ? adjustLightnessDarker(
          { h: finalHsl.h, s: finalHsl.s, l: Math.max(0.14, finalHsl.l - 0.05) },
          [brandFgRgb],
          4.7
        )
      : adjustLightnessLighter(
          { h: finalHsl.h, s: finalHsl.s, l: Math.min(0.86, finalHsl.l + 0.04) },
          [brandFgRgb],
          4.7
        )

  return { brandRgb, brandFgRgb, brandHoverRgb, adjusted }
}

export function resolveAppearanceTokens(state: AppearanceState): ResolvedAppearanceTokens {
  const safePreset: AccentPreset = state.preset in PRESET_ACCENTS ? state.preset : 'apricot'
  const rawHex =
    state.colorMode === 'custom'
      ? normalizeHex(state.customHex) ?? PRESET_ACCENTS[safePreset].hex
      : PRESET_ACCENTS[safePreset].hex
  const rawRgb = hexToRgb(rawHex)
  const rawHsl = rgbToHsl(rawRgb)
  const surfaces = interpolateSurface(state.lightness, state.bgBrightness)

  const { brandRgb, brandFgRgb, brandHoverRgb, adjusted: buttonAdjusted } = resolveBrandButtonPair(
    { ...state, preset: safePreset },
    rawHex,
    rawRgb,
    rawHsl
  )

  let tint50Rgb: RGB
  let tint100Rgb: RGB
  let tint200Rgb: RGB
  let brandTextRgb: RGB
  let emerald800Rgb: RGB
  let emerald900Rgb: RGB

  if (state.lightness === 'light') {
    const tintSeed = hslToRgb({
      h: rawHsl.h,
      s: Math.min(0.82, Math.max(rawHsl.s, 0.25)),
      l: Math.max(0.45, Math.min(0.62, rawHsl.l)),
    })
    tint50Rgb = mixRgb(tintSeed, surfaces.card, 0.1)
    tint100Rgb = mixRgb(tintSeed, surfaces.card, 0.18)
    tint200Rgb = mixRgb(tintSeed, surfaces.card, 0.34)

    const lightTextBgs = [
      surfaces.surface,
      surfaces.card,
      surfaces.slate50,
      surfaces.slate100,
      tint50Rgb,
      tint100Rgb,
    ]
    brandTextRgb = adjustLightnessDarker(rawHsl, lightTextBgs, 5.1)
    emerald800Rgb = adjustLightnessDarker(rawHsl, lightTextBgs, 6.2)
    emerald900Rgb = adjustLightnessDarker(rawHsl, lightTextBgs, 7.6)
  } else {
    // Clamp tint seed lightness in dark mode so light accent text ALWAYS stays >= 5.2:1 even for #ffffff/#ffff00
    const darkTintSeed = hslToRgb({
      h: rawHsl.h,
      s: Math.min(0.65, rawHsl.s),
      l: Math.min(0.32, Math.max(0.16, rawHsl.l * 0.55)),
    })
    tint50Rgb = mixRgb(darkTintSeed, surfaces.surface, 0.24)
    tint100Rgb = mixRgb(darkTintSeed, surfaces.surface, 0.36)
    tint200Rgb = mixRgb(darkTintSeed, surfaces.card, 0.52)

    const darkTextBgs = [
      surfaces.surface,
      surfaces.card,
      surfaces.slate50,
      surfaces.slate100,
      tint50Rgb,
      tint100Rgb,
    ]
    brandTextRgb = adjustLightnessLighter(rawHsl, darkTextBgs, 5.3)
    emerald800Rgb = adjustLightnessLighter(rawHsl, darkTextBgs, 6.8)
    emerald900Rgb = adjustLightnessLighter(rawHsl, darkTextBgs, 8.2)
  }

  const buttonContrast = Number(contrastRatio(brandRgb, brandFgRgb).toFixed(2))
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

  const rawSurfaceRatio = minContrastAgainst(rawRgb, [
    surfaces.surface,
    surfaces.card,
    surfaces.slate100,
  ])
  const wasAutoAdjusted =
    state.colorMode === 'custom' && (buttonAdjusted || rawSurfaceRatio < 4.5)

  const isDark = state.lightness === 'dark'
  const pauseBgHex = isDark ? '#4a372d' : '#3b2b23'
  const pauseFgHex = isDark ? '#fff8f2' : '#ffffff'

  const chartAxisTextHex = isDark ? '#d4e1ee' : '#334155'
  const chartLegendTextHex = isDark ? '#e6eff8' : '#1e293b'
  const chartLabelTextHex = isDark ? '#f0f5fb' : '#1e293b'
  const chartAxisLineHex = isDark ? '#64748b' : '#94a3b8'
  const chartSplitLineHex = isDark ? '#35465d' : '#e2dbd0'
  const chartPieBorderHex = rgbToHex(surfaces.card)
  const chartLabelLineHex = isDark ? '#94a3b8' : '#64748b'

  // Chart line & bar use vibrant theme color while staying clearly visible against card background
  const chartPrimaryLineRgb = isDark
    ? brandTextRgb
    : contrastRatio(brandRgb, surfaces.card) >= 2.75
      ? brandRgb
      : brandTextRgb
  const chartBarRgb = isDark
    ? mixRgb(brandTextRgb, surfaces.card, 0.56)
    : mixRgb(chartPrimaryLineRgb, surfaces.card, 0.62)
  const chartSkipLineHex = isDark ? '#f4b860' : '#9a5b13'

  return {
    rawHex,
    brandHex: rgbToHex(brandRgb),
    brandFgHex: rgbToHex(brandFgRgb),
    brandHoverHex: rgbToHex(brandHoverRgb),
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
    pauseBgHex,
    pauseFgHex,
    chartAxisTextHex,
    chartLegendTextHex,
    chartLabelTextHex,
    chartAxisLineHex,
    chartSplitLineHex,
    chartPieBorderHex,
    chartLabelLineHex,
    chartPrimaryLineHex: rgbToHex(chartPrimaryLineRgb),
    chartBarHex: rgbToHex(chartBarRgb),
    chartSkipLineHex,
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
  s.setProperty('--brand-fg', tokens.brandFgHex)
  s.setProperty('--brand-hover', tokens.brandHoverHex)
  s.setProperty('--brand-text', tokens.brandTextHex)
  s.setProperty('--brand-tint-bg', tokens.tint50Hex)
  s.setProperty('--brand-tint-hover', tokens.tint100Hex)
  s.setProperty('--brand-tint-border', tokens.tint200Hex)
  s.setProperty('--brand-tint-text', tokens.emerald900Hex)
  s.setProperty('--sw-pause-bg', tokens.pauseBgHex)
  s.setProperty('--sw-pause-fg', tokens.pauseFgHex)
  s.setProperty('--surface', tokens.surfaceHex)
  s.setProperty('--color-white', tokens.cardHex)
  s.setProperty('--color-slate-50', tokens.slate50Hex)
  s.setProperty('--color-slate-100', tokens.slate100Hex)
  s.setProperty('--color-slate-200', tokens.slate200Hex)
  s.setProperty('--color-slate-300', tokens.slate300Hex)

  s.setProperty('--color-emerald-50', tokens.tint50Hex)
  s.setProperty('--color-emerald-100', tokens.tint100Hex)
  s.setProperty('--color-emerald-200', tokens.tint200Hex)
  s.setProperty('--color-emerald-300', tokens.tint200Hex)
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
    s.setProperty('--color-emerald-950', '#f4f8ff')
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
    s.setProperty('--color-emerald-950', '#24140b')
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

function resolveSavedPreset(rawKey: unknown): { preset: AccentPreset; migrated: boolean } | null {
  if (typeof rawKey !== 'string') return null
  if (rawKey in PRESET_ACCENTS) {
    return { preset: rawKey as AccentPreset, migrated: false }
  }
  if (rawKey in LEGACY_PRESET_MAP) {
    return { preset: LEGACY_PRESET_MAP[rawKey], migrated: true }
  }
  return null
}

function hydrateAppearanceFromStorage(): void {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as Partial<AppearanceState & { color?: string }>
    const resolved = resolveSavedPreset(saved.preset) ?? resolveSavedPreset(saved.color)
    if (resolved) {
      appearance.preset = resolved.preset
    }
    if (saved.colorMode === 'custom' || saved.colorMode === 'preset') {
      appearance.colorMode = saved.colorMode
    }
    const normHex = typeof saved.customHex === 'string' ? normalizeHex(saved.customHex) : null
    if (appearance.colorMode === 'custom' && normHex) {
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
