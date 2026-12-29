<script setup lang="ts">
import { computed } from 'vue'
import type { ExerciseCategory } from '@/types/studywell'
import { CATEGORY_TO_POSE_KIND, poses, type PoseKind } from '@/data/poses'

const props = withDefaults(
  defineProps<{
    id: string
    category?: ExerciseCategory
    variant?: 'card' | 'practice'
  }>(),
  {
    category: undefined,
    variant: 'card',
  }
)

const poseMeta = computed(() => poses[props.id])

const kind = computed<PoseKind>(() => {
  if (poseMeta.value) return poseMeta.value.kind
  if (props.category) return CATEGORY_TO_POSE_KIND[props.category] ?? 'neck'
  return 'neck'
})

const ariaLabel = computed(() => poseMeta.value?.label ?? '微运动动作方向图示')

const isPractice = computed(() => props.variant === 'practice')

const callouts = computed(() => poseMeta.value?.callouts ?? {})
</script>

<template>
  <figure
    class="micro-pose-figure"
    :class="isPractice ? 'micro-pose-figure--practice' : 'micro-pose-figure--card'"
    data-testid="pose"
    :data-kind="kind"
    :data-variant="variant"
  >
    <!-- Top reference label (practice mode only) -->
    <span
      v-if="isPractice && callouts.top"
      class="micro-pose-guide-label"
      aria-hidden="true"
    >
      {{ callouts.top }}
    </span>

    <div class="micro-pose-stage">
      <!-- Left callout pill (desktop practice only; on mobile shown neatly below to avoid overlap) -->
      <span
        v-if="isPractice && callouts.left"
        class="micro-pose-callout micro-pose-callout--warn hidden sm:inline-flex"
        aria-hidden="true"
      >
        {{ callouts.left }}
      </span>

      <svg
        viewBox="0 0 260 176"
        class="micro-pose-svg"
        role="img"
        :aria-label="ariaLabel"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <!-- Subtle circular dashed framing aura in practice mode -->
        <circle
          v-if="isPractice"
          cx="130"
          cy="90"
          r="76"
          stroke="var(--sw-sticker-guide)"
          stroke-width="1.6"
          stroke-dasharray="4 6"
        />

        <!-- 1. NECK: Cervical side tilt & shoulder drop (颈椎放松) -->
        <g v-if="kind === 'neck'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Neutral vertical reference midline -->
          <path
            d="M130 14 V154"
            stroke="var(--sw-sticker-guide)"
            stroke-width="1.8"
            stroke-dasharray="4 5"
          />

          <!-- Seated shoulders & torso -->
          <path
            d="M78 158 C79 124 95 108 130 108 C165 108 181 124 182 158 Z"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <!-- Collar inner detail -->
          <path
            d="M114 110 C121 118 139 118 146 110"
            stroke="var(--sw-sticker-ink)"
            stroke-width="2.2"
          />
          <path d="M96 134 V156" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.65" />
          <path d="M164 134 V156" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.65" />

          <!-- Tilted neck & head (tilted gently to the right, mirror-friendly) -->
          <g transform="rotate(17 130 108)">
            <!-- Neck -->
            <path
              d="M120 110 L120 82 L140 82 L140 110 Z"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="4.6"
            />
            <!-- Ears -->
            <circle
              cx="103"
              cy="61"
              r="5.5"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="3.6"
            />
            <circle
              cx="157"
              cy="61"
              r="5.5"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="3.6"
            />
            <!-- Head -->
            <ellipse
              cx="130"
              cy="60"
              rx="25"
              ry="27"
              fill="var(--sw-sticker-fill)"
              stroke="var(--sw-sticker-ink)"
              stroke-width="5"
            />
            <!-- Hair cap inner line -->
            <path
              d="M107 52 C116 38 144 38 153 52"
              stroke="var(--sw-sticker-ink)"
              stroke-width="2.4"
            />
            <path
              d="M113 44 C122 39 138 39 147 44"
              stroke="var(--sw-sticker-ink)"
              stroke-width="1.8"
              opacity="0.7"
            />
            <!-- Calm closed eyes & gentle smile -->
            <path d="M117 61 Q121 65 125 61" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M135 61 Q139 65 143 61" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
            <path d="M126 71 Q130 74 134 71" stroke="var(--sw-sticker-ink)" stroke-width="2.1" />
          </g>

          <!-- Subtle stretch cue along left neck side -->
          <path
            d="M105 90 Q100 100 103 111"
            stroke="var(--sw-sticker-guide)"
            stroke-width="2"
            stroke-dasharray="3 4"
          />

          <!-- Clear theme-accent curved arrow showing gentle rightward head tilt -->
          <path
            d="M136 22 C158 24 176 37 183 56"
            stroke="var(--sw-sticker-accent)"
            stroke-width="4.2"
          />
          <path
            d="M173 51 L184 58 L187 45"
            stroke="var(--sw-sticker-accent)"
            stroke-width="4.2"
          />

          <!-- Clear warm-orange downward arrow on opposite shoulder (keep shoulder dropped) -->
          <path d="M72 82 V116" stroke="var(--sw-sticker-warn)" stroke-width="4" />
          <path d="M64 107 L72 117 L80 107" stroke="var(--sw-sticker-warn)" stroke-width="4" />
        </g>

        <!-- 2. SHOULDER: Seated interlaced arms upward extension (坐姿肩背拉伸) -->
        <g v-else-if="kind === 'shoulder'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Upward reference axis -->
          <path
            d="M130 14 V156"
            stroke="var(--sw-sticker-guide)"
            stroke-width="1.6"
            stroke-dasharray="4 5"
          />

          <!-- Raised arms + interlaced hands overhead -->
          <path
            d="M96 112 C80 94 78 66 96 42 C104 31 116 26 130 26 C144 26 156 31 164 42 C182 66 180 94 164 112"
            stroke="var(--sw-sticker-ink)"
            stroke-width="18"
          />
          <path
            d="M96 112 C80 94 78 66 96 42 C104 31 116 26 130 26 C144 26 156 31 164 42 C182 66 180 94 164 112"
            stroke="var(--sw-sticker-fill)"
            stroke-width="9.2"
          />
          <!-- Interlaced palms clasp at top -->
          <rect
            x="114"
            y="18"
            width="32"
            height="16"
            rx="8"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="4.4"
          />
          <path d="M124 22 V30 M130 21 V31 M136 22 V30" stroke="var(--sw-sticker-ink)" stroke-width="2" />

          <!-- Torso -->
          <path
            d="M92 158 L95 110 C96 102 108 98 130 98 C152 98 164 102 165 110 L168 158 Z"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <path d="M114 102 C121 109 139 109 146 102" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />

          <!-- Head -->
          <circle
            cx="130"
            cy="72"
            r="22"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="4.8"
          />
          <path d="M112 65 C120 53 140 53 148 65" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />
          <path d="M120 73 Q123 76 126 73" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
          <path d="M134 73 Q137 76 140 73" stroke="var(--sw-sticker-ink)" stroke-width="2.3" />
          <path d="M126 82 Q130 85 134 82" stroke="var(--sw-sticker-ink)" stroke-width="2" />

          <!-- Symmetric theme-accent upward stretch arrows -->
          <path d="M58 92 V42" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
          <path d="M49 52 L58 41 L67 52" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
          <path d="M202 92 V42" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
          <path d="M193 52 L202 41 L211 52" stroke="var(--sw-sticker-accent)" stroke-width="4.2" />
        </g>

        <!-- 3. EYE: 20-20-20 distant 6m gaze (20-20-20 护眼) -->
        <g v-else-if="kind === 'eye'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Exist-style crisp eye on the left -->
          <path
            d="M32 90 C48 64 76 58 96 64 C112 69 124 79 132 90 C124 101 112 111 96 116 C76 122 48 116 32 90 Z"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <!-- Upper eyelid inner crease -->
          <path
            d="M48 69 C66 57 96 57 116 69"
            stroke="var(--sw-sticker-ink)"
            stroke-width="2.2"
            opacity="0.72"
          />
          <!-- Iris & pupil -->
          <circle
            cx="86"
            cy="90"
            r="17"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="4.2"
          />
          <circle cx="90" cy="90" r="7.5" fill="var(--sw-sticker-ink)" />
          <circle cx="93" cy="86" r="2.6" fill="var(--sw-sticker-fill)" />

          <!-- Dashed 6m sightline with clear theme-accent rightward arrow -->
          <path
            d="M138 90 H182"
            stroke="var(--sw-sticker-accent)"
            stroke-width="3.4"
            stroke-dasharray="5 5"
          />
          <path d="M174 82 L184 90 L174 98" stroke="var(--sw-sticker-accent)" stroke-width="3.8" />

          <!-- Distant 6m landmark (Exist-style tree + horizon sticker) -->
          <circle
            cx="212"
            cy="78"
            r="22"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="4.6"
          />
          <path d="M212 100 V124" stroke="var(--sw-sticker-ink)" stroke-width="4.6" />
          <path d="M196 124 H228" stroke="var(--sw-sticker-ink)" stroke-width="3.6" />
          <!-- Inner leaf / foliage lines -->
          <path d="M212 67 V90" stroke="var(--sw-sticker-accent)" stroke-width="2.4" />
          <path d="M212 81 L202 74 M212 76 L221 70" stroke="var(--sw-sticker-accent)" stroke-width="2.2" />
          <!-- Subtle distant sun sparkle -->
          <circle
            cx="228"
            cy="44"
            r="5.5"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-warn)"
            stroke-width="2.8"
          />
        </g>

        <!-- 4. WRIST: Downward wrist stretch — strictly NEVER wrist circles! (手腕舒展) -->
        <g v-else-if="kind === 'wrist'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Horizontal forearm reference baseline -->
          <path
            d="M28 74 H214"
            stroke="var(--sw-sticker-guide)"
            stroke-width="1.8"
            stroke-dasharray="4 5"
          />

          <!-- Outstretched horizontal forearm + wrist flexed downward + fingers pointing down -->
          <path
            d="M34 64 H122 C136 64 146 70 152 84 L163 119 C165 126 161 131 155 132 C149 133 144 129 142 122 L134 94 C131 87 126 86 118 86 H34 Z"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <!-- Inner sleeve cuff & finger divider lines -->
          <path d="M52 64 V86" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
          <path d="M148 96 L154 122" stroke="var(--sw-sticker-ink)" stroke-width="2.1" opacity="0.75" />
          <path d="M141 101 L147 124" stroke="var(--sw-sticker-ink)" stroke-width="2.1" opacity="0.75" />

          <!-- Opposite helper hand gently pressing fingers downward/back toward body -->
          <path
            d="M214 144 L176 124 C166 119 156 121 154 129 C152 135 157 141 165 144 L204 158"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="4.6"
          />
          <path d="M167 127 L177 132" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.75" />

          <!-- Bold unmistakable theme-accent DOWNWARD press arrow -->
          <path
            d="M168 48 C192 58 202 82 195 112"
            stroke="var(--sw-sticker-accent)"
            stroke-width="4.4"
          />
          <path
            d="M185 104 L195 114 L205 104"
            stroke="var(--sw-sticker-accent)"
            stroke-width="4.4"
          />

          <!-- Secondary warm-orange gentle forearm stretch indicator along top of wrist -->
          <path d="M114 52 H144" stroke="var(--sw-sticker-warn)" stroke-width="3.2" />
          <path d="M137 46 L145 52 L137 58" stroke="var(--sw-sticker-warn)" stroke-width="3.2" />
        </g>

        <!-- 5. ANKLE: Heel planted, toes flexing/lifting UPWARD (坐姿踝泵/踮脚) -->
        <g v-else-if="kind === 'ankle'" stroke-linecap="round" stroke-linejoin="round">
          <!-- Floor reference baseline -->
          <path
            d="M42 146 H220"
            stroke="var(--sw-sticker-guide)"
            stroke-width="2.2"
            stroke-dasharray="5 5"
          />

          <!-- Lower leg / sock + foot with heel on ground & toes tilted clearly UPWARD -->
          <path
            d="M84 36 H118 V106 L167 88 C176 85 184 89 187 98 C190 106 186 114 176 118 L112 142 C96 147 84 139 84 124 Z"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <!-- Sock rib stripes & ankle bone dot -->
          <path d="M84 52 H118" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
          <path d="M84 62 H118" stroke="var(--sw-sticker-ink)" stroke-width="2" opacity="0.7" />
          <circle
            cx="102"
            cy="121"
            r="5.5"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="2.8"
          />
          <!-- Toe cap line -->
          <path d="M159 93 C163 102 165 110 164 120" stroke="var(--sw-sticker-ink)" stroke-width="2.2" opacity="0.75" />

          <!-- Subtle dashed resting-foot outline on floor to accentuate upward toe-lift -->
          <path
            d="M126 142 H182"
            stroke="var(--sw-sticker-warn)"
            stroke-width="2.4"
            stroke-dasharray="3 4"
            opacity="0.7"
          />

          <!-- Bold unmistakable theme-accent UPWARD toe-lift curved arrow -->
          <path
            d="M204 136 C214 110 207 82 188 64"
            stroke="var(--sw-sticker-accent)"
            stroke-width="4.4"
          />
          <path
            d="M186 76 L187 63 L200 66"
            stroke="var(--sw-sticker-accent)"
            stroke-width="4.4"
          />
        </g>

        <!-- 6. BREATHING: Calm 4-4-4 rhythmic deep breathing (4-4-4 深呼吸, NO 4-7-8) -->
        <g v-else stroke-linecap="round" stroke-linejoin="round">
          <!-- Seated calm torso -->
          <path
            d="M54 156 C56 126 70 112 98 112 C126 112 140 126 142 156 Z"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <path d="M84 115 C91 122 105 122 112 115" stroke="var(--sw-sticker-ink)" stroke-width="2.2" />

          <!-- Peaceful head with closed eyes -->
          <circle
            cx="98"
            cy="74"
            r="26"
            fill="var(--sw-sticker-fill)"
            stroke="var(--sw-sticker-ink)"
            stroke-width="5"
          />
          <path d="M76 66 C85 52 111 52 120 66" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
          <path d="M86 75 Q90 79 94 75" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
          <path d="M102 75 Q106 79 110 75" stroke="var(--sw-sticker-ink)" stroke-width="2.4" />
          <path d="M94 86 Q98 89 102 86" stroke="var(--sw-sticker-ink)" stroke-width="2.1" />

          <!-- Gentle rhythmic breath waves (4-4-4 balanced flow) -->
          <path
            d="M142 64 C156 54 170 54 184 64 C196 72 208 72 218 64"
            stroke="var(--sw-sticker-accent)"
            stroke-width="3.8"
          />
          <path
            d="M210 59 L219 64 L212 72"
            stroke="var(--sw-sticker-accent)"
            stroke-width="3.4"
          />

          <path
            d="M144 86 C160 76 176 76 192 86 C204 94 214 94 224 86"
            stroke="var(--sw-sticker-accent)"
            stroke-width="3.8"
          />
          <path
            d="M216 81 L225 86 L218 94"
            stroke="var(--sw-sticker-accent)"
            stroke-width="3.4"
          />

          <path
            d="M142 108 C156 98 170 98 184 108 C194 115 204 115 212 108"
            stroke="var(--sw-sticker-accent)"
            stroke-width="3.2"
            opacity="0.82"
          />

          <!-- Equal 4-4-4 cadence indicator dots (3 equal beats) -->
          <circle cx="164" cy="136" r="4.5" fill="var(--sw-sticker-accent)" />
          <path d="M174 136 H184" stroke="var(--sw-sticker-guide)" stroke-width="2.2" />
          <circle cx="192" cy="136" r="4.5" fill="var(--sw-sticker-accent)" />
          <path d="M202 136 H212" stroke="var(--sw-sticker-guide)" stroke-width="2.2" />
          <circle cx="220" cy="136" r="4.5" fill="var(--sw-sticker-accent)" />
        </g>
      </svg>

      <!-- Right callout pill (desktop practice only) -->
      <span
        v-if="isPractice && callouts.right"
        class="micro-pose-callout micro-pose-callout--accent hidden sm:inline-flex"
        aria-hidden="true"
      >
        {{ callouts.right }}
      </span>
    </div>

    <!-- Mobile compact direction callouts row (only in practice mode on <640px, zero overlap) -->
    <div
      v-if="isPractice && (callouts.left || callouts.right)"
      class="mt-1 flex flex-wrap items-center justify-center gap-1.5 sm:hidden"
      aria-hidden="true"
    >
      <span v-if="callouts.left" class="micro-pose-callout micro-pose-callout--warn">
        {{ callouts.left }}
      </span>
      <span v-if="callouts.right" class="micro-pose-callout micro-pose-callout--accent">
        {{ callouts.right }}
      </span>
    </div>
  </figure>
</template>
