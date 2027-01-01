<script setup lang="ts">
import { mdiAccountGroupOutline, mdiClockOutline, mdiStar } from '@mdi/js'
import { computed } from 'vue'
import type { RecipeSummary } from '@/api/types'
import { duration } from '@/lib/duration'
import FavoriteButton from './FavoriteButton.vue'
import MarkedText from './MarkedText.vue'
import { ratingText } from './rating'
import RecipeCover from './RecipeCover.vue'

/** `compact`: una fila, para la lista. `q`: lo que se busca, para resaltarlo en el título. */
const { recipe, compact = false, q = '' } = defineProps<{ recipe: RecipeSummary; compact?: boolean; q?: string }>()

const time = computed(() => {
  const minutes = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  return minutes > 0 ? duration(minutes) : null
})
</script>

<template>
  <v-card
    tag="article"
    border
    flat
    class="recipe-card d-flex"
    :class="compact ? 'recipe-card--compact align-center' : 'flex-column'"
  >
    <div class="recipe-card__cover" :data-cover="recipe.id">
      <RecipeCover :recipe="recipe" :sizes="compact ? '112px' : '(max-width: 959px) 50vw, 300px'" />
    </div>
    <FavoriteButton :recipe="recipe" size="40" class="recipe-card__favorite" />
    <div class="recipe-card__body d-flex flex-column flex-grow-1">
      <h2 class="text-title-medium font-weight-bold clamp-2">
        <router-link :to="{ name: 'recipe', params: { id: recipe.id } }"
          ><MarkedText :text="recipe.title" :q="q"
        /></router-link>
      </h2>
      <p v-if="recipe.category" class="text-body-small text-medium-emphasis mt-1">{{ recipe.category.name }}</p>
      <div
        v-if="time || recipe.servings || recipe.average_rating"
        class="recipe-card__facts text-body-small text-medium-emphasis mt-auto pt-3"
      >
        <span v-if="time"><v-icon :icon="mdiClockOutline" size="16" />{{ $t(time.key, time.values) }}</span>
        <span v-if="recipe.servings">
          <v-icon :icon="mdiAccountGroupOutline" size="16" />{{ $t('recipes.servings', recipe.servings) }}
        </span>
        <span v-if="recipe.average_rating">
          <v-icon :icon="mdiStar" size="16" color="secondary" />
          <span class="d-sr-only">{{ $t('personal.averageOf') }}</span>
          {{ ratingText(recipe.average_rating, $i18n.locale) }}
        </span>
      </div>
    </div>
  </v-card>
</template>

<style scoped>
/* El enlace es el título, para que se lea bien en voz alta, pero se pulsa en toda la tarjeta */
.recipe-card a {
  color: inherit;
  text-decoration: none;
}
.recipe-card a::after {
  content: '';
  position: absolute;
  inset: 0;
}
.recipe-card a:focus-visible {
  outline: none;
}
.recipe-card:has(a:focus-visible) {
  outline: 3px solid rgb(var(--v-theme-accent));
  outline-offset: 2px;
}
.recipe-card {
  transition:
    transform 0.2s,
    box-shadow 0.2s;
}
@media (hover: hover) {
  .recipe-card:hover {
    box-shadow: 0 10px 28px rgb(38 45 71 / 0.18);
    transform: translateY(-3px);
  }
}
.recipe-card__cover {
  position: relative;
  aspect-ratio: 16 / 10;
  overflow: hidden;
}
/* Sobre la foto o, en la lista, al final de la fila */
.recipe-card__favorite {
  top: 8px;
  inset-inline-end: 8px;
}
/* Con ratón, los corazones vacíos solo salen al ir a usarlos: así destacan las que ya son favoritas */
@media (hover: hover) {
  .recipe-card__favorite[aria-pressed='false'] {
    opacity: 0;
  }
  .recipe-card:hover .recipe-card__favorite,
  .recipe-card:focus-within .recipe-card__favorite {
    opacity: 1;
  }
}
.recipe-card__body {
  min-width: 0;
  padding: 16px;
}
.recipe-card--compact .recipe-card__cover {
  flex: 0 0 112px;
  align-self: stretch;
  aspect-ratio: auto;
  min-height: 72px;
}
.recipe-card--compact .recipe-card__body {
  padding: 10px 60px 10px 16px;
}
.recipe-card--compact .recipe-card__favorite {
  top: calc(50% - 20px);
}
.recipe-card--compact .recipe-card__facts {
  padding-top: 4px !important;
}
.recipe-card__facts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
}
.recipe-card__facts span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
</style>
