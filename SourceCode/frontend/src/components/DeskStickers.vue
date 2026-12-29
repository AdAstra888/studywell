<script setup lang="ts">
defineProps<{
  faded: boolean
}>()
</script>

<template>
  <div
    data-testid="desk-stickers"
    class="desk-stickers-layer"
    :class="{ 'is-calm-hidden': faded }"
    aria-hidden="true"
  >
    <!-- Sticker 1: Over-ear Headphones (top-left) -->
    <div class="desk-sticker desk-sticker--headphones">
      <svg viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g stroke-linecap="round" stroke-linejoin="round">
          <path
            d="M38 110 C38 56 64 30 100 30 C136 30 162 56 162 110"
            stroke="var(--sticker-stroke)"
            stroke-width="20"
            fill="none"
          />
          <path
            d="M38 110 C38 56 64 30 100 30 C136 30 162 56 162 110"
            stroke="var(--sticker-fill)"
            stroke-width="10.5"
            fill="none"
          />
          <rect
            x="24"
            y="102"
            width="32"
            height="60"
            rx="15"
            transform="rotate(-7 40 132)"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5.2"
          />
          <rect
            x="47"
            y="108"
            width="16"
            height="48"
            rx="8"
            transform="rotate(-7 55 132)"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="4.8"
          />
          <rect
            x="144"
            y="102"
            width="32"
            height="60"
            rx="15"
            transform="rotate(7 160 132)"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5.2"
          />
          <rect
            x="137"
            y="108"
            width="16"
            height="48"
            rx="8"
            transform="rotate(7 145 132)"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="4.8"
          />
          <path
            d="M72 34 C82 29 118 29 128 34 C126 42 116 44 100 44 C84 44 74 42 72 34 Z"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="4.6"
          />
          <path
            d="M37 115 C34 126 35 138 39 149"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.85"
          />
          <path
            d="M163 115 C166 126 165 138 161 149"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.85"
          />
          <path d="M44 92 L50 92" stroke="var(--sticker-stroke)" stroke-width="2.2" />
          <path d="M150 92 L156 92" stroke="var(--sticker-stroke)" stroke-width="2.2" />
          <path
            d="M84 37 C94 35 106 35 116 37"
            stroke="var(--sticker-stroke)"
            stroke-width="1.8"
            opacity="0.7"
          />
          <path
            d="M174 58 V36 L190 32 V52"
            stroke="var(--sticker-stroke)"
            stroke-width="3.2"
            fill="none"
          />
          <circle
            cx="170"
            cy="58"
            r="5"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="3.2"
          />
          <circle
            cx="186"
            cy="52"
            r="5"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="3.2"
          />
        </g>
      </svg>
    </div>

    <!-- Sticker 2: Open Book / Notebook (bottom-left) -->
    <div class="desk-sticker desk-sticker--book">
      <svg viewBox="0 0 220 175" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g stroke-linecap="round" stroke-linejoin="round">
          <path
            d="M18 46 C46 38 78 40 110 56 C142 40 174 38 202 46 L196 138 C168 128 138 130 110 144 C82 130 52 128 24 138 Z"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5.4"
          />
          <path
            d="M26 36 C54 27 84 31 110 48 C136 31 166 27 194 36 L189 124 C162 115 134 118 110 133 C86 118 58 115 31 124 Z"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5"
          />
          <path
            d="M122 128 L122 158 L131 151 L140 158 L140 123"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="4.2"
          />
          <path d="M110 48 L110 133" stroke="var(--sticker-stroke)" stroke-width="2.6" />
          <path
            d="M44 52 C62 48 80 51 96 59"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.8"
          />
          <path
            d="M43 68 C61 64 79 67 96 75"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.8"
          />
          <path
            d="M42 84 C60 80 78 83 96 91"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.8"
          />
          <path
            d="M41 100 C56 97 70 98 84 104"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.8"
          />
          <rect
            x="125"
            y="54"
            width="11"
            height="11"
            rx="2.5"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
          />
          <path
            d="M127.5 59.5 L130 62 L134.5 56.5"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
          />
          <path
            d="M143 58 C155 55 167 55 178 58"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.8"
          />
          <rect
            x="125"
            y="74"
            width="11"
            height="11"
            rx="2.5"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
          />
          <path
            d="M127.5 79.5 L130 82 L134.5 76.5"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
          />
          <path
            d="M143 78 C155 75 167 75 177 78"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.8"
          />
          <path
            d="M125 99 C143 94 161 94 176 98"
            stroke="var(--sticker-stroke)"
            stroke-width="2"
            opacity="0.75"
          />
          <path
            d="M31 129 C58 121 85 124 106 137"
            stroke="var(--sticker-stroke)"
            stroke-width="1.6"
            opacity="0.65"
          />
          <path
            d="M189 129 C162 121 135 124 114 137"
            stroke="var(--sticker-stroke)"
            stroke-width="1.6"
            opacity="0.65"
          />
        </g>
      </svg>
    </div>

    <!-- Sticker 3: Takeaway Coffee Cup (top-right) -->
    <div class="desk-sticker desk-sticker--coffee">
      <svg viewBox="0 0 170 200" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g stroke-linecap="round" stroke-linejoin="round">
          <path
            d="M72 34 C66 24 78 18 73 9"
            stroke="var(--sticker-steam)"
            stroke-width="2.6"
            opacity="0.75"
          />
          <path
            d="M96 32 C90 22 102 16 97 7"
            stroke="var(--sticker-steam)"
            stroke-width="2.6"
            opacity="0.75"
          />
          <path
            d="M40 72 L53 174 C54.5 182 62 186 85 186 C108 186 115.5 182 117 174 L130 72 Z"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5.2"
          />
          <rect
            x="31"
            y="57"
            width="108"
            height="16"
            rx="7.5"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5.2"
          />
          <path
            d="M43 57 L49 44 C51 40 55 39 60 39 H110 C115 39 119 40 121 44 L127 57 Z"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="5.2"
          />
          <path
            d="M45 104 C68 109 102 109 125 104"
            stroke="var(--sticker-stroke)"
            stroke-width="2.3"
          />
          <path
            d="M49 144 C70 149 100 149 121 144"
            stroke="var(--sticker-stroke)"
            stroke-width="2.3"
          />
          <circle cx="85" cy="126" r="10.5" stroke="var(--sticker-stroke)" stroke-width="2.1" />
          <path
            d="M81 128 C82.5 123 86 121 90 121.5 C89.5 126 86 129 81 128 Z"
            stroke="var(--sticker-stroke)"
            stroke-width="1.9"
            fill="var(--sticker-fill)"
          />
          <path
            d="M52 49 H118"
            stroke="var(--sticker-stroke)"
            stroke-width="1.8"
            opacity="0.75"
          />
          <path d="M98 44 H110" stroke="var(--sticker-stroke)" stroke-width="2" />
        </g>
      </svg>
    </div>

    <!-- Sticker 4: Pencil + Tiny Sparkle (bottom-right) -->
    <div class="desk-sticker desk-sticker--pencil">
      <svg viewBox="0 0 170 140" fill="none" xmlns="http://www.w3.org/2000/svg">
        <g stroke-linecap="round" stroke-linejoin="round">
          <g transform="rotate(-22 86 78)">
            <path
              d="M36 64 H134 L154 78 L134 92 H36 C28 92 24 88 24 80 V76 C24 68 28 64 36 64 Z"
              fill="var(--sticker-fill)"
              stroke="var(--sticker-stroke)"
              stroke-width="5"
            />
            <path d="M42 64 V92" stroke="var(--sticker-stroke)" stroke-width="2.4" />
            <path d="M52 64 V92" stroke="var(--sticker-stroke)" stroke-width="2.4" />
            <path
              d="M47 64 V92"
              stroke="var(--sticker-stroke)"
              stroke-width="1.6"
              opacity="0.6"
            />
            <path
              d="M52 73 H134"
              stroke="var(--sticker-stroke)"
              stroke-width="1.8"
              opacity="0.75"
            />
            <path
              d="M52 83 H134"
              stroke="var(--sticker-stroke)"
              stroke-width="1.8"
              opacity="0.75"
            />
            <path
              d="M134 64 C131 70 131 86 134 92"
              stroke="var(--sticker-stroke)"
              stroke-width="2.2"
            />
            <path d="M145 72 L154 78 L145 84 Z" fill="var(--sticker-stroke)" />
          </g>
          <path
            d="M42 22 C44 32 48 36 58 38 C48 40 44 44 42 54 C40 44 36 40 26 38 C36 36 40 32 42 22 Z"
            fill="var(--sticker-fill)"
            stroke="var(--sticker-stroke)"
            stroke-width="3.6"
          />
        </g>
      </svg>
    </div>

    <!-- Subtle Exist-style pastel accent tags (only visible on wide desktop, clear of all controls) -->
    <span class="desk-deco-pill desk-deco-pill--left">桌边自习 · 轻提醒</span>
    <span class="desk-deco-pill desk-deco-pill--right">到期舒展 2 分钟</span>
  </div>
</template>
