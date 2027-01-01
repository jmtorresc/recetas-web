<script setup lang="ts">
import { mdiStar, mdiStarOutline } from '@mdi/js'
import { ref, useId } from 'vue'

/** De 1 a 5 estrellas. Son botones de opción: se eligen con las flechas, y pulsar la elegida la quita. */
defineProps<{ label: string; readonly?: boolean }>()
const rating = defineModel<number | null>({ required: true })

const name = useId()
/** La estrella que tiene el ratón encima. */
const hovered = ref<number | null>(null)
</script>

<template>
  <fieldset class="stars" :disabled="readonly" @pointerleave="hovered = null">
    <legend class="d-sr-only">{{ label }}</legend>
    <label
      v-for="n in 5"
      :key="n"
      :class="{ 'is-hint': hovered !== null }"
      @pointerenter="hovered = $event.pointerType === 'mouse' && !readonly ? n : null"
    >
      <input
        type="radio"
        class="d-sr-only"
        :name="name"
        :value="n"
        :checked="rating === n"
        :aria-label="$t('personal.stars', n)"
        @click="rating === n && (rating = null)"
        @change="rating = n"
      />
      <v-icon :icon="n <= (hovered ?? rating ?? 0) ? mdiStar : mdiStarOutline" size="30" color="secondary" />
    </label>
  </fieldset>
</template>

<style scoped>
.stars {
  display: inline-flex;
  margin: 0 0 0 -6px;
  padding: 0;
  border: 0;
}
.stars label {
  position: relative;
  padding: 6px;
  border-radius: 12px;
  cursor: pointer;
}
.stars:disabled label {
  cursor: default;
}
.stars label:has(:focus-visible) {
  outline: 3px solid rgb(var(--v-theme-accent));
  outline-offset: -2px;
}
.stars .v-icon {
  display: block;
}
.stars .is-hint .v-icon {
  opacity: 0.75;
}
</style>
