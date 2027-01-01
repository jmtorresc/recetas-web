<script setup lang="ts">
import { ringPath, seeded } from '@/lib/rings'

/** Espera de una pantalla entera: los aros del logotipo de la primera versión, girando. */
const { size = 96 } = defineProps<{ size?: number }>()

const random = seeded('recetas')
const rings = [40, 31, 22].map((radius) => ringPath(random, { cx: 50, cy: 50, radius, wobble: 0.1 }))
</script>

<template>
  <div role="status" :aria-label="$t('common.loading')" class="d-inline-flex">
    <svg :width="size" :height="size" viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <path v-for="ring in rings" :key="ring" :d="ring" class="ring" />
      <circle cx="50" cy="50" r="9" class="core" />
    </svg>
  </div>
</template>

<style scoped>
.ring {
  stroke-width: 3;
  stroke-linecap: round;
  transform-origin: center;
  animation: turn 7s linear infinite;
}
.ring:nth-child(1) {
  stroke: rgb(var(--v-theme-primary));
}
.ring:nth-child(2) {
  stroke: rgb(var(--v-theme-secondary));
  animation-duration: 5s;
  animation-direction: reverse;
}
.ring:nth-child(3) {
  stroke: rgb(var(--v-theme-accent));
  animation-duration: 3s;
}
.core {
  fill: rgb(var(--v-theme-accent));
}
@keyframes turn {
  to {
    transform: rotate(1turn);
  }
}
</style>
