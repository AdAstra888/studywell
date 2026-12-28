<script setup lang="ts">
import { computed } from 'vue'
import { poses } from '@/data/poses'
const props = defineProps<{ id: string }>()
const pose = computed(() => poses[props.id])
</script>

<template>
  <figure v-if="pose" class="mt-3 overflow-hidden rounded-2xl bg-emerald-50 py-2" data-testid="pose" :data-kind="pose.kind">
    <svg viewBox="0 0 260 112" class="h-28 w-full" role="img" :aria-label="pose.label"
      stroke-linecap="round" stroke-linejoin="round" fill="none">
      <circle cx="130" cy="56" r="53" fill="var(--color-emerald-100)" />
      <ellipse cx="130" cy="102" rx="70" ry="4" fill="var(--color-emerald-200)" />
      <g v-if="pose.kind === 'ankle'">
        <path d="M73 22V65H111M80 66V99M104 66V99" stroke="#849aaa" stroke-width="6"/>
        <path d="M90 21V49" stroke="var(--brand)" stroke-width="27"/>
        <path d="M94 54H139V89" stroke="#334960" stroke-width="16"/>
        <path d="M139 88V96L167 83" stroke="#e99454" stroke-width="10"/>
        <path d="M138 98H171" stroke="currentColor" stroke-dasharray="3 4"/>
      </g>
      <g v-else>
        <path d="M96 94H164" stroke="#849aaa" stroke-width="13"/>
        <path d="M114 96V85H146V96" stroke="#334960" stroke-width="15"/>
        <path d="M130 43V56" stroke="#e9a374" stroke-width="11"/>
        <path d="M108 83L106 62Q106 51 122 49Q130 56 138 49Q154 51 154 62L152 83Z" fill="var(--brand)"/>
        <g :transform="pose.kind === 'neck' ? 'rotate(-24 130 48)' : undefined">
          <circle cx="130" cy="30" r="16" fill="#24384b"/>
          <rect x="117" y="21" width="26" height="26" rx="12" fill="#ffc497"/>
          <path d="M116 31Q129 29 134 22L144 30Q145 14 130 14Q115 14 116 31" fill="#24384b"/>
          <path d="M125 34h1M135 34h1" stroke="#24384b" stroke-width="2.5"/>
          <path d="M128 40q2 2 5 0" stroke="#8f4a32" stroke-width="1.6"/>
        </g>
        <path :d="pose.arms || 'M109 58L101 78L116 88M151 58L159 78L144 88'" stroke="#f3ae7f" stroke-width="9"/>
        <g v-if="pose.kind === 'eye'">
          <path d="M147 33H205" stroke="currentColor" stroke-dasharray="3 4"/>
          <circle cx="216" cy="26" r="7" fill="#efa346"/>
          <path d="M191 58L208 38L218 49L226 42L240 58Z" fill="var(--brand)"/>
        </g>
      </g>
      <path :d="pose.arrow" stroke="var(--color-emerald-800)" stroke-width="3"/>
    </svg>
    <figcaption class="text-center text-xs font-semibold text-emerald-800">{{ pose.label }}</figcaption>
  </figure>
</template>
