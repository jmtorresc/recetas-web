<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import type { RecipeSummary } from '@/api/types'
import { ringPath, seeded } from '@/lib/rings'
import { categoryStyle } from './categories'
import { photoAttrs } from './photos'

/**
 * Portada de una receta: su foto o, si no tiene, el color y el icono de su categoría y unos aros que
 * salen del identificador, así que cada receta tiene la suya y es siempre la misma. `sizes` es lo que
 * ocupará en la página, como en una <img>.
 */
const { recipe, sizes } = defineProps<{ recipe: Pick<RecipeSummary, 'id' | 'category' | 'cover'>; sizes: string }>()

/** Sin conexión, o si la acaban de cambiar, la foto no llega: mejor la dibujada que un hueco. */
const failed = ref(false)
watch(
  () => recipe.cover?.id,
  () => (failed.value = false),
)

const gradient = useId()
const style = computed(() => categoryStyle(recipe.category?.icon))
const rings = computed(() => {
  const random = seeded(recipe.id)
  const center = { cx: 45 + random() * 70, cy: 36 + random() * 28 }
  return [22, 34, 48, 64, 82].map((radius) => ringPath(random, { ...center, radius, wobble: 0.09 }))
})
</script>

<template>
  <img
    v-if="recipe.cover && !failed"
    v-bind="photoAttrs(recipe.cover, sizes)"
    alt=""
    loading="lazy"
    class="cover"
    @error="failed = true"
  />
  <svg v-else viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" class="cover">
    <defs>
      <linearGradient :id="gradient" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="style.colors[0]" />
        <stop offset="1" :stop-color="style.colors[1]" />
      </linearGradient>
    </defs>
    <rect width="160" height="100" :fill="`url(#${gradient})`" />
    <g fill="#fff" fill-opacity=".05" stroke="#fff" stroke-opacity=".28" stroke-width="1.4">
      <path v-for="ring in rings" :key="ring" :d="ring" />
    </g>
    <path :d="style.icon" fill="#fff" fill-opacity=".95" transform="translate(62 32) scale(1.5)" />
  </svg>
</template>

<style scoped>
.cover {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
