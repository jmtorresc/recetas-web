<script setup lang="ts">
import { computed, useId } from 'vue'
import { categoryStyle } from '@/features/recipes/categories'

/** El icono de una categoría con sus colores: los de la portada de sus recetas sin foto. */
const { icon } = defineProps<{ icon: string | null | undefined }>()
const gradient = useId()
const style = computed(() => categoryStyle(icon))
</script>

<template>
  <svg viewBox="0 0 40 40" aria-hidden="true" class="badge">
    <defs>
      <linearGradient :id="gradient" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="style.colors[0]" />
        <stop offset="1" :stop-color="style.colors[1]" />
      </linearGradient>
    </defs>
    <rect width="40" height="40" rx="12" :fill="`url(#${gradient})`" />
    <path :d="style.icon" fill="#fff" transform="translate(8 8)" />
  </svg>
</template>

<style scoped>
.badge {
  display: block;
  flex: none;
  width: 40px;
  height: 40px;
}
</style>
