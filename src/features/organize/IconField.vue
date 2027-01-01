<script setup lang="ts">
import { useId } from 'vue'
import { CATEGORY_ICONS } from '@/features/recipes/categories'
import CategoryBadge from './CategoryBadge.vue'

/**
 * El icono de una categoría, entre los que conocen todas las aplicaciones. Son botones de opción: se eligen con
 * las flechas. Si tiene uno que aquí no se conoce, no hay ninguno elegido y se queda como está.
 */
const model = defineModel<string | null>({ required: true })
const name = useId()
</script>

<template>
  <fieldset class="icons">
    <legend class="text-label-large mb-2">{{ $t('organize.icon') }}</legend>
    <div class="icons__grid">
      <label v-for="icon in [...CATEGORY_ICONS, null]" :key="icon ?? ''">
        <input
          type="radio"
          class="d-sr-only"
          :name="name"
          :value="icon ?? ''"
          :checked="model === icon"
          @change="model = icon"
        />
        <CategoryBadge :icon="icon" />
        <span class="text-body-small">{{ $t(`organize.icons.${icon ?? 'other'}`) }}</span>
      </label>
    </div>
  </fieldset>
</template>

<style scoped>
.icons {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.icons__grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.icons label {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 10px 4px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 16px;
  text-align: center;
  cursor: pointer;
}
.icons label:hover {
  background: rgba(var(--v-theme-primary), 0.06);
}
.icons label:has(:checked) {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
  box-shadow: inset 0 0 0 1px rgb(var(--v-theme-primary));
}
.icons label:has(:focus-visible) {
  outline: 3px solid rgb(var(--v-theme-accent));
  outline-offset: 2px;
}
</style>
