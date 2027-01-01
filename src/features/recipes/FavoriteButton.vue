<script setup lang="ts">
import { mdiHeart, mdiHeartOutline } from '@mdi/js'
import { ref } from 'vue'
import type { RecipeSummary } from '@/api/types'
import { useReadOnly } from '@/lib/readOnly'
import { usePersonal } from './personal'

/** El corazón de una receta, encima de su portada. Sin conexión no se puede cambiar: solo se ve en las que lo son. */
const { recipe } = defineProps<{ recipe: RecipeSummary }>()
const { annotate } = usePersonal()
const readOnly = useReadOnly()

/** Late al marcarla, no cada vez que se ve una que ya lo estaba. */
const beating = ref(false)

function toggle(): void {
  const is_favorite = !recipe.personal.is_favorite
  beating.value = is_favorite
  void annotate(recipe, { is_favorite })
}
</script>

<template>
  <v-btn
    v-if="!readOnly || recipe.personal.is_favorite"
    icon
    :readonly="readOnly"
    variant="flat"
    color="surface"
    class="favorite"
    :aria-label="$t('personal.favorite', { title: recipe.title })"
    :aria-pressed="recipe.personal.is_favorite"
    @click="toggle"
  >
    <v-icon
      :class="{ 'is-beating': beating }"
      :icon="recipe.personal.is_favorite ? mdiHeart : mdiHeartOutline"
      @animationend="beating = false"
    />
  </v-btn>
</template>

<style scoped>
.favorite {
  position: absolute;
  /* La tarjeta entera es un enlace: el corazón va encima */
  z-index: 1;
  color: rgb(var(--v-theme-secondary)) !important;
}
.is-beating {
  animation: beat 0.3s;
}
@keyframes beat {
  40% {
    transform: scale(1.3);
  }
}
</style>
