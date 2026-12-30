<script setup lang="ts">
import { computed } from 'vue'
import type { ExerciseCategory } from '@/types/studywell'
import {
  CATEGORY_TO_POSE_KIND,
  poses,
  resolveStepPoseInfo,
  type PoseKind,
} from '@/data/poses'

const props = withDefaults(
  defineProps<{
    id: string
    category?: ExerciseCategory
    variant?: 'card' | 'practice'
    stepIndex?: number
    stepDurationSeconds?: number
    isDemoMode?: boolean
  }>(),
  {
    category: undefined,
    variant: 'card',
    stepIndex: undefined,
    stepDurationSeconds: undefined,
    isDemoMode: false,
  }
)

const poseMeta = computed(() => poses[props.id])

const kind = computed<PoseKind>(() => {
  if (poseMeta.value) return poseMeta.value.kind
  if (props.category) return CATEGORY_TO_POSE_KIND[props.category] ?? 'neck'
  return 'neck'
})

const isPractice = computed(() => props.variant === 'practice')

const effectiveStep = computed(() => {
  const maxStep = kind.value === 'eye' ? 2 : 3
  if (!isPractice.value && props.stepIndex === undefined) {
    return poseMeta.value?.cardStepIndex ?? 0
  }
  const raw = props.stepIndex ?? 0
  return Math.min(maxStep, Math.max(0, raw))
})

const resolvedStepInfo = computed(() =>
  resolveStepPoseInfo(poseMeta.value, effectiveStep.value, {
    stepDurationSeconds: props.stepDurationSeconds,
    isDemoMode: props.isDemoMode,
  })
)

const ariaLabel = computed(() =>
  isPractice.value ? resolvedStepInfo.value.ariaLabel : (poseMeta.value?.label ?? '微运动动作方向图示')
)

const callouts = computed(() => resolvedStepInfo.value.callouts)
</script>

<template>
  <figure
    class="micro-pose-figure"
    :class="isPractice ? 'micro-pose-figure--practice' : 'micro-pose-figure--card'"
    data-testid="pose"
    :data-kind="kind"
    :data-pose-kind="kind"
    :data-pose-step="effectiveStep"
    :data-variant="variant"
  >
    <!-- Top reference label (practice mode only) -->
    <span
      v-if="isPractice && callouts.top"
      data-testid="pose-callout-top"
      class="micro-pose-guide-label"
    >
      {{ callouts.top }}
    </span>

    <div class="micro-pose-stage">
      <!-- Left callout pill (desktop practice only; mobile renders compact pair below to avoid overlap) -->
      <span
        v-if="isPractice && callouts.left"
        data-testid="pose-callout-left"
        class="micro-pose-callout micro-pose-callout--warn hidden sm:inline-flex"
      >
        {{ callouts.left }}
      </span>

      <svg
        viewBox="0 0 260 176"
        class="micro-pose-svg"
        role="img"
        :aria-label="ariaLabel"
        :data-pose-kind="kind"
        :data-pose-step="effectiveStep"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <!-- Organic hand-drawn white sticker backing aura in practice mode (no mechanical dashed box) -->
        <circle
          v-if="isPractice"
          cx="130"
          cy="90"
          r="74"
          stroke="var(--sw-sticker-guide)"
          stroke-width="1.5"
          stroke-dasharray="3 8"
          opacity="0.72"
        />
        <!-- Tiny Home-style 4-point stationery sparkle accent in practice mode -->
        <path
          v-if="isPractice"
          d="M214 26 C215.5 32 218 34.5 224 36 C218 37.5 215.5 40 214 46 C212.5 40 210 37.5 204 36 C210 34.5 212.5 32 214 26 Z"
          fill="var(--sw-sticker-fill)"
          stroke="var(--sw-sticker-ink)"
          stroke-width="2.6"
          stroke-linejoin="round"
          opacity="0.85"
        />

        <!-- ================================================================
             1. NECK: ex_cervical_relax (4 synchronized steps)
             0: 端坐沉肩 (upright, level gaze, both shoulders drop — NO tilt)
             1: 颈后拉伸 (chin tucked slightly forward/down, stretch back of neck)
             2: 左右侧屈 (clear side tilt + green tilt arc + orange opposite shoulder drop)
             3: 缓息重复 (upright return + gentle alternating left/right arcs)
             ================================================================ -->
        <g v-if="kind === 'neck'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Step 0: Upright level gaze + both shoulders naturally dropped (ZERO tilt) -->
          <template v-if="effectiveStep === 0">
            <path d="M130 14 V154" stroke="var(--sw-sticker-guide)" stroke-width="1.8" stroke-dasharray="4 5" />
            <!-- Seated shoulders & torso -->
            <path
              d="M78 158 C79 124 95 108 130 108 C165 108 181 124 182 158 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M114 110 C121 118 139 118 146 110" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M96 134 V156 M164 134 V156" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.65" />
            <!-- Perfectly upright neck & head (no rotation!) -->
            <path d="M120 110 L120 84 L140 84 L140 110 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.6" />
            <circle cx="103" cy="60" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <circle cx="157" cy="60" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <ellipse cx="130" cy="59" rx="25" ry="27" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M107 51 C116 37 144 37 153 51" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <!-- Open calm forward-looking eyes & gentle smile -->
            <circle cx="121" cy="60" r="2.7" fill="var(--sw-sticker-ink)" />
            <circle cx="139" cy="60" r="2.7" fill="var(--sw-sticker-ink)" />
            <path d="M125 71 Q130 74 135 71" stroke="var(--sw-sticker-ink)" stroke-width="2.1" />
            <!-- Horizontal eye-level guide -->
            <path d="M168 60 H198" stroke="var(--sw-sticker-accent)" stroke-width="3.2" stroke-dasharray="4 4" />
            <path d="M192 54 L200 60 L192 66" stroke="var(--sw-sticker-accent)" stroke-width="3.4" />
            <!-- Symmetric gentle shoulder-drop arrows on BOTH sides -->
            <path d="M68 84 V116 M60 107 L68 117 L76 107" stroke="var(--sw-sticker-warn)" stroke-width="3.8" />
            <path d="M192 84 V116 M184 107 L192 117 L200 107" stroke="var(--sw-sticker-warn)" stroke-width="3.8" />
          </template>

          <!-- Step 1: Chin tuck / gentle forward nod stretching back of neck -->
          <template v-else-if="effectiveStep === 1">
            <!-- Seated torso (slight profile-front angle to show chin tuck clearly) -->
            <path
              d="M78 158 C79 124 96 108 130 108 C164 108 181 124 182 158 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M114 110 C121 118 139 118 146 110" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M96 134 V156 M164 134 V156" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.65" />
            <!-- Subtle neck-back stretch curve behind upper neck -->
            <path d="M94 58 C84 74 86 94 98 106" stroke="var(--sw-sticker-warn)" stroke-width="3.2" stroke-dasharray="4 4" />
            <!-- Neck slightly inclined down + chin tucked lower toward chest -->
            <path d="M121 110 L121 90 L139 90 L139 110 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.4" />
            <circle cx="104" cy="70" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <circle cx="156" cy="70" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <ellipse cx="130" cy="71" rx="25" ry="26" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <!-- Lower hairline & downward gaze showing tucked chin -->
            <path d="M107 62 C116 48 144 48 153 62" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M117 75 Q121 79 125 75 M135 75 Q139 79 143 75" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M126 84 Q130 86 134 84" stroke="var(--sw-sticker-ink)" stroke-width="2" />
            <!-- Clear downward chin-tuck short arc arrow -->
            <path d="M174 58 C184 72 182 90 170 102" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
            <path d="M167 91 L169 103 L181 99" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
          </template>

          <!-- Step 2: Clear side tilt + neutral midline + green tilt arc + orange opposite shoulder drop -->
          <template v-else-if="effectiveStep === 2">
            <path d="M130 14 V154" stroke="var(--sw-sticker-guide)" stroke-width="1.8" stroke-dasharray="4 5" />
            <path
              d="M78 158 C79 124 95 108 130 108 C165 108 181 124 182 158 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M114 110 C121 118 139 118 146 110" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M96 134 V156 M164 134 V156" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.65" />
            <g transform="rotate(18 130 108)">
              <path d="M120 110 L120 82 L140 82 L140 110 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.6" />
              <circle cx="103" cy="61" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
              <circle cx="157" cy="61" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
              <ellipse cx="130" cy="60" rx="25" ry="27" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
              <path d="M107 52 C116 38 144 38 153 52" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
              <path d="M117 61 Q121 65 125 61 M135 61 Q139 65 143 61" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
              <path d="M126 71 Q130 74 134 71" stroke="var(--sw-sticker-ink)" stroke-width="2.1" />
            </g>
            <path d="M105 90 Q100 100 103 111" stroke="var(--sw-sticker-guide)" stroke-width="2" stroke-dasharray="3 4" />
            <path d="M136 22 C158 24 176 37 183 56" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
            <path d="M173 51 L184 58 L187 45" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
            <path d="M72 82 V116 M64 107 L72 117 L80 107" stroke="var(--sw-sticker-warn)" stroke-width="4" />
          </template>

          <!-- Step 3: Gentle upright return + symmetric small alternating left/right arcs -->
          <template v-else>
            <path d="M130 14 V154" stroke="var(--sw-sticker-guide)" stroke-width="1.8" stroke-dasharray="4 5" />
            <path
              d="M78 158 C79 124 95 108 130 108 C165 108 181 124 182 158 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M114 110 C121 118 139 118 146 110" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M96 134 V156 M164 134 V156" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.65" />
            <path d="M120 110 L120 84 L140 84 L140 110 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.6" />
            <circle cx="103" cy="60" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <circle cx="157" cy="60" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <ellipse cx="130" cy="59" rx="25" ry="27" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M107 51 C116 37 144 37 153 51" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M117 60 Q121 64 125 60 M135 60 Q139 64 143 60" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M126 71 Q130 74 134 71" stroke="var(--sw-sticker-ink)" stroke-width="2.1" />
            <!-- Gentle symmetric left & right alternating arcs -->
            <path d="M98 30 C84 36 74 49 72 64" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
            <path d="M66 56 L72 65 L79 57 M91 26 L99 30 L94 38" stroke="var(--sw-sticker-accent)" stroke-width="3.2" />
            <path d="M162 30 C176 36 186 49 188 64" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
            <path d="M181 57 L188 65 L194 56 M166 38 L161 30 L169 26" stroke="var(--sw-sticker-accent)" stroke-width="3.2" />
          </template>
        </g>

        <!-- ================================================================
             2. SHOULDER: ex_shoulder_stretch (4 synchronized steps)
             0: 十指交叉 (hands clasped in front of chest, ready)
             1: 吸气上举 (arms raised overhead + upward arrows)
             2: 呼气放松 (arms lowered + downward shoulder relaxation arrows)
             3: 均匀重复 (gentle bidirectional vertical arrows)
             ================================================================ -->
        <g v-else-if="kind === 'shoulder'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Step 0: Interlaced hands in front of chest (ready) -->
          <template v-if="effectiveStep === 0">
            <path d="M92 158 L95 104 C96 96 108 92 130 92 C152 92 164 96 165 104 L168 158 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <circle cx="130" cy="64" r="22" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.8" />
            <path d="M112 57 C120 45 140 45 148 57" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <circle cx="122" cy="65" r="2.5" fill="var(--sw-sticker-ink)" />
            <circle cx="138" cy="65" r="2.5" fill="var(--sw-sticker-ink)" />
            <path d="M126 74 Q130 77 134 74" stroke="var(--sw-sticker-ink)" stroke-width="2" />
            <!-- Arms bent forward to chest clasp -->
            <path d="M94 106 C76 116 78 134 114 134 M166 106 C184 116 182 134 146 134" stroke="var(--sw-sticker-ink)" stroke-width="14" />
            <path d="M94 106 C76 116 78 134 114 134 M166 106 C184 116 182 134 146 134" stroke="var(--sw-sticker-fill)" stroke-width="6.8" />
            <!-- Interlaced fingers clasp at chest -->
            <rect x="112" y="124" width="36" height="19" rx="9" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.4" />
            <path d="M123 128 V139 M130 127 V140 M137 128 V139" stroke="var(--sw-sticker-accent)" stroke-width="2.6" />
            <!-- Gentle inward clasp cue arrows -->
            <path d="M74 148 H100 M93 142 L101 148 L93 154" stroke="var(--sw-sticker-accent)" stroke-width="3.2" />
            <path d="M186 148 H160 M167 142 L159 148 L167 154" stroke="var(--sw-sticker-accent)" stroke-width="3.2" />
          </template>

          <!-- Step 1: Arms extended overhead + symmetric upward green arrows -->
          <template v-else-if="effectiveStep === 1">
            <path d="M130 14 V156" stroke="var(--sw-sticker-guide)" stroke-width="1.6" stroke-dasharray="4 5" />
            <path d="M96 112 C80 94 78 66 96 42 C104 31 116 26 130 26 C144 26 156 31 164 42 C182 66 180 94 164 112" stroke="var(--sw-sticker-ink)" stroke-width="18" />
            <path d="M96 112 C80 94 78 66 96 42 C104 31 116 26 130 26 C144 26 156 31 164 42 C182 66 180 94 164 112" stroke="var(--sw-sticker-fill)" stroke-width="9.2" />
            <rect x="114" y="18" width="32" height="16" rx="8" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.4" />
            <path d="M124 22 V30 M130 21 V31 M136 22 V30" stroke="var(--sw-sticker-ink)" stroke-width="2" />
            <path d="M92 158 L95 110 C96 102 108 98 130 98 C152 98 164 102 165 110 L168 158 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M114 102 C121 109 139 109 146 102" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <circle cx="130" cy="72" r="22" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.8" />
            <path d="M112 65 C120 53 140 53 148 65" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M120 73 Q123 76 126 73 M134 73 Q137 76 140 73" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
            <path d="M126 82 Q130 85 134 82" stroke="var(--sw-sticker-ink)" stroke-width="2" />
            <path d="M58 92 V42 M49 52 L58 41 L67 52" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
            <path d="M202 92 V42 M193 52 L202 41 L211 52" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
          </template>

          <!-- Step 2: Arms gently lowered, shoulders relaxed down -->
          <template v-else-if="effectiveStep === 2">
            <path d="M84 158 C85 122 98 106 130 106 C162 106 175 122 176 158 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M114 109 C121 116 139 116 146 109" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <!-- Relaxed lowered arms resting alongside body -->
            <path d="M90 120 C76 132 76 144 82 156 M170 120 C184 132 184 144 178 156" stroke="var(--sw-sticker-ink)" stroke-width="12" />
            <path d="M90 120 C76 132 76 144 82 156 M170 120 C184 132 184 144 178 156" stroke="var(--sw-sticker-fill)" stroke-width="5.5" />
            <circle cx="130" cy="70" r="23" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.8" />
            <path d="M112 63 C120 51 140 51 148 63" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M119 72 Q123 76 127 72 M133 72 Q137 76 141 72" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
            <path d="M126 82 Q130 85 134 82" stroke="var(--sw-sticker-ink)" stroke-width="2" />
            <!-- Gentle downward exhale relaxation arrows -->
            <path d="M62 66 V112 M53 102 L62 113 L71 102" stroke="var(--sw-sticker-warn)" stroke-width="4" />
            <path d="M198 66 V112 M189 102 L198 113 L207 102" stroke="var(--sw-sticker-warn)" stroke-width="4" />
          </template>

          <!-- Step 3: Gentle up/down reciprocating rhythm -->
          <template v-else>
            <path d="M96 112 C82 96 84 74 102 58 M164 112 C178 96 176 74 158 58" stroke="var(--sw-sticker-ink)" stroke-width="15" />
            <path d="M96 112 C82 96 84 74 102 58 M164 112 C178 96 176 74 158 58" stroke="var(--sw-sticker-fill)" stroke-width="7.5" />
            <path d="M92 158 L95 108 C96 100 108 96 130 96 C152 96 164 100 165 108 L168 158 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <circle cx="130" cy="70" r="22" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.8" />
            <path d="M112 63 C120 51 140 51 148 63" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <path d="M120 71 Q123 74 126 71 M134 71 Q137 74 140 71" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
            <path d="M126 80 Q130 83 134 80" stroke="var(--sw-sticker-ink)" stroke-width="2" />
            <!-- Up & down bidirectional arrows on both sides -->
            <path d="M58 54 V116 M50 63 L58 53 L66 63 M50 107 L58 117 L66 107" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
            <path d="M202 54 V116 M194 63 L202 53 L210 63 M194 107 L202 117 L210 107" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
          </template>
        </g>

        <!-- ================================================================
             3. EYE: ex_eye_20_20_20 (3 synchronized steps)
             0: 移开视线 (look away up-right from near screen)
             1: 远眺6米 (horizontal gaze line to 6m distant green tree)
             2: 眨眼注视 (gentle blinking eyelids + soothing arcs)
             ================================================================ -->
        <g v-else-if="kind === 'eye'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Step 0: Gaze moving away up-right from nearby screen -->
          <template v-if="effectiveStep === 0">
            <!-- Small nearby screen at bottom-left -->
            <rect x="36" y="108" width="52" height="34" rx="6" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4" />
            <path d="M52 142 L48 152 H76 L72 142" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
            <path d="M46 120 H78 M46 130 H68" stroke="var(--sw-sticker-guide)" stroke-width="2.2" />
            <!-- Crisp eye shifting gaze up-right away from screen -->
            <path d="M104 88 C118 66 142 61 160 66 C174 70 184 79 190 88 C184 97 174 106 160 110 C142 115 118 110 104 88 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.8" />
            <circle cx="152" cy="85" r="14" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="3.8" />
            <circle cx="157" cy="81" r="6" fill="var(--sw-sticker-ink)" />
            <circle cx="159" cy="79" r="2.2" fill="var(--sw-sticker-fill)" />
            <!-- Diagonal away-from-screen arrow -->
            <path d="M174 68 L216 38" stroke="var(--sw-sticker-accent)" stroke-width="4" stroke-dasharray="5 5" />
            <path d="M204 37 L218 37 L214 50" stroke="var(--sw-sticker-accent)" stroke-width="4" />
            <!-- Subtle cross/shift cue from screen -->
            <path d="M88 104 L106 94" stroke="var(--sw-sticker-warn)" stroke-width="2.8" stroke-dasharray="3 4" />
          </template>

          <!-- Step 1: 6m distant gaze to green tree landmark -->
          <template v-else-if="effectiveStep === 1">
            <path d="M32 90 C48 64 76 58 96 64 C112 69 124 79 132 90 C124 101 112 111 96 116 C76 122 48 116 32 90 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M48 69 C66 57 96 57 116 69" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.72" />
            <circle cx="86" cy="90" r="17" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.2" />
            <circle cx="90" cy="90" r="7.5" fill="var(--sw-sticker-ink)" />
            <circle cx="93" cy="86" r="2.6" fill="var(--sw-sticker-fill)" />
            <path d="M138 90 H182" stroke="var(--sw-sticker-accent)" stroke-width="3.4" stroke-dasharray="5 5" />
            <path d="M174 82 L184 90 L174 98" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <circle cx="212" cy="78" r="22" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.6" />
            <path d="M212 100 V124 M196 124 H228" stroke="var(--sw-sticker-ink)" stroke-width="4.2" />
            <path d="M212 67 V90 M212 81 L202 74 M212 76 L221 70" stroke="var(--sw-sticker-accent)" stroke-width="2.4" />
            <circle cx="228" cy="44" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-warn)" stroke-width="2.8" />
          </template>

          <!-- Step 2: Gentle natural blinking / soothing eyelids -->
          <template v-else>
            <!-- Softly closed / blinking calm almond eye -->
            <path d="M68 92 C88 112 114 118 130 118 C146 118 172 112 192 92" stroke="var(--sw-sticker-ink)" stroke-width="5.2" />
            <path d="M76 90 C96 76 164 76 184 90" stroke="var(--sw-sticker-ink)" stroke-width="2.4" stroke-dasharray="4 5" opacity="0.65" />
            <!-- Soft eyelashes along blinking lid -->
            <path d="M96 111 L90 124 M114 117 L111 131 M130 118 V133 M146 117 L149 131 M164 111 L170 124" stroke="var(--sw-sticker-ink)" stroke-width="3.4" />
            <!-- Soothing eyelid blink open/close arcs above -->
            <path d="M92 60 C114 46 146 46 168 60" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <path d="M130 40 V58 M123 51 L130 59 L137 51" stroke="var(--sw-sticker-accent)" stroke-width="3.4" />
            <!-- Tiny moisture/comfort sparkle dots -->
            <circle cx="62" cy="70" r="4" fill="var(--sw-sticker-accent)" />
            <circle cx="198" cy="70" r="4" fill="var(--sw-sticker-accent)" />
          </template>
        </g>

        <!-- ================================================================
             4. WRIST: ex_wrist_flex (4 synchronized steps — ZERO wrist circles!)
             0: 掌心下压 (forearm level, fingers pressed DOWNWARD + green downward arc)
             1: 翻掌上拉 (palm forward, fingers pulled UPWARD + green upward arc)
             2: 握拳张开 (closed fist -> open 5-finger hand)
             3: 左右交替 (mirrored hands with gentle horizontal alternate swap arrows)
             ================================================================ -->
        <g v-else-if="kind === 'wrist'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Step 0: Palm down, opposite hand gently pulling fingers DOWNWARD -->
          <template v-if="effectiveStep === 0">
            <path d="M28 74 H214" stroke="var(--sw-sticker-guide)" stroke-width="1.8" stroke-dasharray="4 5" />
            <path
              d="M34 64 H122 C136 64 146 70 152 84 L163 119 C165 126 161 131 155 132 C149 133 144 129 142 122 L134 94 C131 87 126 86 118 86 H34 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M52 64 V86 M148 96 L154 122 M141 101 L147 124" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.8" />
            <path
              d="M214 144 L176 124 C166 119 156 121 154 129 C152 135 157 141 165 144 L204 158"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="4.6"
            />
            <path d="M168 48 C192 58 202 82 195 112" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
            <path d="M185 104 L195 114 L205 104" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
            <path d="M114 52 H144 M137 46 L145 52 L137 58" stroke="var(--sw-sticker-warn)" stroke-width="3.2" />
          </template>

          <!-- Step 1: Palm flipped forward, opposite hand gently pulling fingers UPWARD -->
          <template v-else-if="effectiveStep === 1">
            <path d="M28 112 H214" stroke="var(--sw-sticker-guide)" stroke-width="1.8" stroke-dasharray="4 5" />
            <path
              d="M34 122 H122 C136 122 146 116 152 102 L163 67 C165 60 161 55 155 54 C149 53 144 57 142 64 L134 92 C131 99 126 100 118 100 H34 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M52 100 V122 M148 90 L154 64 M141 85 L147 62" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.8" />
            <!-- Helper hand pulling raised fingers back/upward -->
            <path
              d="M214 42 L176 62 C166 67 156 65 154 57 C152 51 157 45 165 42 L204 28"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="4.6"
            />
            <!-- Bold upward green stretch arrow -->
            <path d="M196 132 C202 104 192 80 172 68" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
            <path d="M174 80 L170 67 L184 66" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
          </template>

          <!-- Step 2: Light closed fist -> five fingers gently splayed open -->
          <template v-else-if="effectiveStep === 2">
            <!-- Left: Light closed fist -->
            <rect x="44" y="68" width="52" height="50" rx="16" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.8" />
            <path d="M58 68 V88 M70 68 V88 M82 68 V88" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M56 96 C66 90 80 90 88 98" stroke="var(--sw-sticker-ink)" stroke-width="3.2" />
            <path d="M58 118 V142 H82 V118" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.4" />
            <!-- Transition arrow -->
            <path d="M108 92 H134 M126 84 L135 92 L126 100" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <!-- Right: Open splayed 5-finger hand -->
            <path
              d="M168 142 V116 L154 98 C150 93 156 87 161 91 L169 100 V64 C169 58 178 58 178 64 V92 L182 56 C182 50 191 50 191 56 V92 L196 60 C197 54 205 55 205 61 V96 L210 72 C211 67 219 69 218 75 L210 116 V142 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="4.4"
            />
            <!-- Gentle spread rays -->
            <path d="M166 46 L160 36 M190 42 V30 M214 50 L222 40" stroke="var(--sw-sticker-accent)" stroke-width="3.2" />
          </template>

          <!-- Step 3: Left & right hands alternating gently -->
          <template v-else>
            <!-- Left hand palm -->
            <path d="M44 128 V76 C44 68 53 68 53 76 V92 L58 64 C59 57 68 58 68 65 V90 L73 66 C74 59 83 61 82 68 L79 96 L88 86 C93 81 99 87 95 93 L82 118 V128 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.4" />
            <!-- Right mirrored hand palm -->
            <path d="M216 128 V76 C216 68 207 68 207 76 V92 L202 64 C201 57 192 58 192 65 V90 L187 66 C186 59 177 61 178 68 L181 96 L172 86 C167 81 161 87 165 93 L178 118 V128 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="4.4" />
            <!-- Bidirectional gentle swap arrows -->
            <path d="M108 82 H152 M144 74 L153 82 L144 90" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <path d="M152 108 H108 M116 100 L107 108 L116 116" stroke="var(--sw-sticker-warn)" stroke-width="3.8" />
          </template>
        </g>

        <!-- ================================================================
             5. ANKLE: ex_ankle_pump (4 synchronized steps)
             0: 坐直平放 (foot flat on ground baseline)
             1: 勾起脚尖 (heel planted, toes clearly lifted UPWARD + green up arc)
             2: 踮起脚尖 (forefoot planted, heel clearly lifted UPWARD + green up arrow)
             3: 交替重复 (balanced alternating toe-up & heel-up bidirectional arcs)
             ================================================================ -->
        <g v-else-if="kind === 'ankle'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Floor reference baseline (all 4 steps) -->
          <path d="M42 146 H220" stroke="var(--sw-sticker-guide)" stroke-width="2.2" stroke-dasharray="5 5" />

          <!-- Step 0: Foot resting completely flat on ground -->
          <template v-if="effectiveStep === 0">
            <path
              d="M84 36 H118 V112 H178 C188 112 194 119 194 128 C194 137 187 143 176 143 H98 C88 143 84 136 84 126 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M84 52 H118 M84 62 H118" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />
            <circle cx="102" cy="124" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="2.8" />
            <path d="M166 113 V142" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.7" />
            <!-- 90-degree knee/ankle alignment square cue -->
            <path d="M126 98 H138 V110" stroke="var(--sw-sticker-accent)" stroke-width="3" />
          </template>

          <!-- Step 1: Heel planted on ground, toes lifted clearly UPWARD -->
          <template v-else-if="effectiveStep === 1">
            <path
              d="M84 36 H118 V106 L167 88 C176 85 184 89 187 98 C190 106 186 114 176 118 L112 142 C96 147 84 139 84 124 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M84 52 H118 M84 62 H118" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />
            <circle cx="102" cy="121" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="2.8" />
            <path d="M159 93 C163 102 165 110 164 120" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />
            <path d="M126 142 H182" stroke="var(--sw-sticker-warn)" stroke-width="2.4" stroke-dasharray="3 4" opacity="0.7" />
            <path d="M204 136 C214 110 207 82 188 64" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
            <path d="M186 76 L187 63 L200 66" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
          </template>

          <!-- Step 2: Forefoot planted on ground, heel lifted UPWARD (tip-toe) -->
          <template v-else-if="effectiveStep === 2">
            <path
              d="M90 26 H124 V92 L176 118 C186 123 190 131 186 138 C182 144 172 145 162 142 L100 116 C92 112 90 104 90 94 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M90 42 H124 M90 52 H124" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />
            <circle cx="108" cy="96" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="2.8" />
            <path d="M162 112 C158 122 155 130 155 138" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />
            <!-- Clear upward heel-lift arrow behind heel -->
            <path d="M68 140 V92 M59 102 L68 91 L77 102" stroke="var(--sw-sticker-accent)" stroke-width="4.4" />
            <!-- Ground contact dot at forefoot -->
            <circle cx="174" cy="144" r="4" fill="var(--sw-sticker-warn)" />
          </template>

          <!-- Step 3: Alternating toe-up & heel-up bidirectional pump -->
          <template v-else>
            <path
              d="M84 36 H118 V110 H176 C186 110 192 117 192 126 C192 135 185 141 174 141 H98 C88 141 84 134 84 124 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <path d="M84 52 H118 M84 62 H118" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />
            <circle cx="102" cy="122" r="5.5" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="2.8" />
            <!-- Toe up-and-down bidirectional arc -->
            <path d="M204 136 C213 114 209 92 195 76" stroke="var(--sw-sticker-accent)" stroke-width="4" />
            <path d="M194 87 L194 75 L206 78 M197 126 L204 137 L213 128" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
            <!-- Heel lift gentle secondary up arrow -->
            <path d="M66 138 V100 M59 108 L66 99 L73 108" stroke="var(--sw-sticker-warn)" stroke-width="3.4" />
          </template>
        </g>

        <!-- ================================================================
             6. BREATHING: ex_breathing_444 (4 synchronized steps — strict 561af80)
             0: 缓慢吸气 (inward airflow waves pointing TOWARD nose)
             1: 屏息保持 (peaceful stillness halo, NO in/out flow arrows)
             2: 缓慢呼气 (outward airflow waves + gentle shoulder drop cue)
             3: 重复练习 (calm figure + 3-beat rhythmic 4-4-4 cycle)
             ================================================================ -->
        <g v-else stroke-linecap="round" stroke-linejoin="round">
          <!-- Step 0: Slow nasal inhale (inward arrows pointing toward nose) -->
          <template v-if="effectiveStep === 0">
            <path d="M54 156 C56 126 70 112 98 112 C126 112 140 126 142 156 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M84 115 C91 122 105 122 112 115" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <circle cx="98" cy="74" r="26" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M76 66 C85 52 111 52 120 66 M86 75 Q90 79 94 75 M102 75 Q106 79 110 75 M94 86 Q98 89 102 86" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
            <!-- Smooth INWARD airflow waves pointing LEFT toward nose -->
            <path d="M218 64 C202 56 186 56 170 64 C158 70 148 70 138 66" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <path d="M147 59 L137 66 L146 74" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
            <path d="M222 88 C204 80 188 80 172 88 C160 94 150 94 140 88" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <path d="M149 81 L139 88 L148 96" stroke="var(--sw-sticker-accent)" stroke-width="3.6" />
          </template>

          <!-- Step 1: Calm 4s hold (still concentric ring, NO in/out airflow arrows) -->
          <template v-else-if="effectiveStep === 1">
            <!-- Calm stillness halo -->
            <circle cx="130" cy="88" r="62" stroke="var(--sw-sticker-accent)" stroke-width="3" stroke-dasharray="6 6" opacity="0.85" />
            <circle cx="130" cy="88" r="50" stroke="var(--sw-sticker-accent)" stroke-width="2" opacity="0.45" />
            <!-- Centered peaceful seated figure -->
            <path d="M84 156 C86 126 100 112 130 112 C160 112 174 126 176 156 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M116 115 C123 122 137 122 144 115" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <circle cx="130" cy="74" r="25" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M108 66 C117 52 143 52 152 66 M118 75 Q122 79 126 75 M134 75 Q138 79 142 75 M126 86 Q130 88 134 86" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
          </template>

          <!-- Step 2: Slow mouth exhale (outward airflow waves + gentle shoulder drop) -->
          <template v-else-if="effectiveStep === 2">
            <path d="M54 156 C56 126 70 112 98 112 C126 112 140 126 142 156 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M84 115 C91 122 105 122 112 115" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
            <circle cx="98" cy="74" r="26" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M76 66 C85 52 111 52 120 66 M86 75 Q90 79 94 75 M102 75 Q106 79 110 75 M94 86 Q98 89 102 86" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
            <!-- Outward breath waves -->
            <path d="M142 64 C156 54 170 54 184 64 C196 72 208 72 218 64" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <path d="M210 59 L219 64 L212 72" stroke="var(--sw-sticker-accent)" stroke-width="3.4" />
            <path d="M144 86 C160 76 176 76 192 86 C204 94 214 94 224 86" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <path d="M216 81 L225 86 L218 94" stroke="var(--sw-sticker-accent)" stroke-width="3.4" />
            <path d="M142 108 C156 98 170 98 184 108 C194 115 204 115 212 108" stroke="var(--sw-sticker-accent)" stroke-width="3.2" opacity="0.82" />
            <!-- Subtle shoulder drop arrow on left -->
            <path d="M40 100 V126 M34 119 L40 127 L46 119" stroke="var(--sw-sticker-warn)" stroke-width="3.2" />
            <!-- Three equal 4-4-4 cadence dots -->
            <circle cx="164" cy="136" r="4.2" fill="var(--sw-sticker-accent)" />
            <path d="M174 136 H184" stroke="var(--sw-sticker-guide)" stroke-width="2.2" />
            <circle cx="192" cy="136" r="4.2" fill="var(--sw-sticker-accent)" />
            <path d="M202 136 H212" stroke="var(--sw-sticker-guide)" stroke-width="2.2" />
            <circle cx="220" cy="136" r="4.2" fill="var(--sw-sticker-accent)" />
          </template>

          <!-- Step 3: Gentle rhythmic 3-beat repetition cycle -->
          <template v-else>
            <path d="M52 156 C54 126 68 112 96 112 C124 112 138 126 140 156 Z" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <circle cx="96" cy="74" r="25" fill="var(--sw-sticker-fill)" stroke="var(--sw-sticker-ink)" stroke-width="5" />
            <path d="M74 66 C83 52 109 52 118 66 M84 75 Q88 79 92 75 M100 75 Q104 79 108 75 M92 86 Q96 89 100 86" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
            <!-- Gentle 3-beat cycle ring on the right -->
            <path d="M188 54 A34 34 0 1 1 158 70" stroke="var(--sw-sticker-accent)" stroke-width="4" />
            <path d="M180 48 L190 54 L182 62" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />
            <circle cx="188" cy="54" r="4.5" fill="var(--sw-sticker-accent)" />
            <circle cx="216" cy="102" r="4.5" fill="var(--sw-sticker-accent)" />
            <circle cx="160" cy="102" r="4.5" fill="var(--sw-sticker-accent)" />
          </template>
        </g>
      </svg>

      <!-- Right callout pill (desktop practice only) -->
      <span
        v-if="isPractice && callouts.right"
        data-testid="pose-callout-right"
        class="micro-pose-callout micro-pose-callout--accent hidden sm:inline-flex"
      >
        {{ callouts.right }}
      </span>
    </div>

    <!-- Mobile compact direction callouts row (only in practice mode on <640px, zero overlap) -->
    <div
      v-if="isPractice && (callouts.left || callouts.right)"
      class="mt-1 flex flex-wrap items-center justify-center gap-1.5 sm:hidden"
    >
      <span
        v-if="callouts.left"
        data-testid="pose-callout-left-mobile"
        class="micro-pose-callout micro-pose-callout--warn"
      >
        {{ callouts.left }}
      </span>
      <span
        v-if="callouts.right"
        data-testid="pose-callout-right-mobile"
        class="micro-pose-callout micro-pose-callout--accent"
      >
        {{ callouts.right }}
      </span>
    </div>
  </figure>
</template>
