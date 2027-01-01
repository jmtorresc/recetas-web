<script setup lang="ts">
import { mdiMinus, mdiPlus } from '@mdi/js'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatQuantity } from './scale'

/** Para cuántos se cocina. Si la receta no lo dice, por cuánto se multiplican las cantidades. */
const { servings } = defineProps<{ servings: number | null }>()
const factor = defineModel<number>({ required: true })

const FACTORS = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10]
const MAX_SERVINGS = 99
const { t, locale } = useI18n()

const people = computed(() => (servings ? Math.round(servings * factor.value) : null))
const less = computed(() =>
  servings && people.value
    ? people.value > 1
      ? (people.value - 1) / servings
      : null
    : (FACTORS.filter((value) => value < factor.value).at(-1) ?? null),
)
const more = computed(() =>
  servings && people.value
    ? people.value < MAX_SERVINGS
      ? (people.value + 1) / servings
      : null
    : (FACTORS.find((value) => value > factor.value) ?? null),
)
const label = computed(() =>
  people.value === null ? `× ${formatQuantity(factor.value, locale.value)}` : t('recipes.servings', people.value),
)
</script>

<template>
  <div class="stepper" role="group" :aria-label="$t(servings ? 'recipe.servings' : 'recipe.amounts')">
    <v-btn
      :icon="mdiMinus"
      size="36"
      variant="text"
      :disabled="less === null"
      :aria-label="$t(servings ? 'recipe.fewer' : 'recipe.lessAmount')"
      @click="factor = less!"
    />
    <output class="text-label-large" aria-live="polite">{{ label }}</output>
    <v-btn
      :icon="mdiPlus"
      size="36"
      variant="text"
      :disabled="more === null"
      :aria-label="$t(servings ? 'recipe.more' : 'recipe.moreAmount')"
      @click="factor = more!"
    />
  </div>
</template>

<style scoped>
.stepper {
  display: inline-flex;
  align-items: center;
  padding: 2px;
  border: 1px solid rgba(var(--v-border-color), 0.3);
  border-radius: 999px;
}
.stepper output {
  min-width: 48px;
  padding-inline: 4px;
  text-align: center;
  white-space: nowrap;
}
@media print {
  .stepper {
    border: 0;
  }
  .stepper .v-btn {
    display: none;
  }
}
</style>
