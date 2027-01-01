<script setup lang="ts">
import { mdiHeartOutline, mdiPlus, mdiPotSteamOutline, mdiViewGridOutline, mdiViewListOutline } from '@mdi/js'
import { computed, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useDisplay } from 'vuetify'
import type { Resource } from '@/api/resource'
import type { Page, RecipeSummary } from '@/api/types'
import AppLogo from '@/components/AppLogo.vue'
import ErrorState from '@/components/ErrorState.vue'
import { useAuthStore } from '@/features/auth/store'
import { useReadOnly } from '@/lib/readOnly'
import { read, write } from '@/lib/storage'
import { useCatalogStore } from '@/stores/catalog'
import { useConnectionStore } from '@/stores/connection'
import { categoryStyle } from './categories'
import { fromRoute, SORTS, toRoute, type RecipeFilters } from './filters'
import RecipeCard from './RecipeCard.vue'
import SearchField from './SearchField.vue'
import { useRecipesStore } from './store'

/**
 * Inicio y recetario en una sola pantalla, como en el boceto: el buscador está en el centro y, al
 * buscar, sube y deja sitio a las recetas.
 */
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const { xs, smAndDown } = useDisplay()
const auth = useAuthStore()
const catalog = useCatalogStore()
const connection = useConnectionStore()
const recipes = useRecipesStore()
const readOnly = useReadOnly()

const browsing = computed(() => route.name === 'recipes')
const filters = computed(() => fromRoute(route.query))
const page = shallowRef<Resource<Page<RecipeSummary>> | null>(null)
const results = computed(() => page.value?.data ?? null)
const category = computed(() => catalog.bySlug.get(filters.value.category))
/** Atajos de Inicio: las categorías que tienen algo dentro. */
const suggestions = computed(() => catalog.categories.data?.filter((item) => item.recipes_count !== 0) ?? [])
const firstName = computed(() => auth.account?.name.split(/\s+/)[0])

/** Lo que Inicio enseña debajo del buscador. */
const newest = shallowRef<Resource<Page<RecipeSummary>> | null>(null)
const favorites = shallowRef<Resource<Page<RecipeSummary>> | null>(null)
const noRecipes = computed(() => newest.value?.data?.meta.total === 0 && !newest.value.saved)
const shelves = computed(() => [
  // Sin favoritas no hay nada que contar: la sección ni sale
  ...(favorites.value?.data?.data.length
    ? [
        {
          title: t('nav.favorites'),
          all: t('home.allFavorites'),
          query: toRoute({ favorite: true }),
          recipes: favorites.value.data.data.slice(0, 6),
        },
      ]
    : []),
  {
    title: t('home.newest'),
    all: t('home.browse'),
    query: toRoute({ sort: '-created_at' }),
    recipes: newest.value?.data?.data.slice(0, 12),
  },
])

/** Las recetas en filas y no en tarjetas. Se recuerda en este navegador. */
const compact = ref(read('compact') === '1')
watch(compact, (value) => write('compact', value ? '1' : '0'))

/** La parte del recetario que se está viendo, si no es entero. */
const place = computed(() => {
  if (filters.value.favorite) return t('nav.favorites')
  const tag = catalog.tagBySlug.get(filters.value.tag)
  return [category.value?.name, tag?.name].filter(Boolean).join(' · ') || undefined
})
const heading = computed(() => {
  if (filters.value.q) return t('recipes.resultsFor', { q: filters.value.q })
  return place.value ?? t('nav.allRecipes')
})
const noFavorites = computed(() => filters.value.favorite && !filters.value.q)
const sortItems = computed(() => [
  { value: '', title: t(filters.value.q ? 'recipes.sorts.relevance' : 'recipes.sorts.title') },
  ...SORTS.filter((sort) => filters.value.q || sort !== 'title').map((sort) => ({
    value: sort,
    title: t(`recipes.sorts.${sort}`),
  })),
])

/** Lo que se ve son las guardadas en el navegador, que pueden no ser todas. */
const saved = computed(() => page.value?.saved ?? false)
const emptyText = computed(() => {
  if (saved.value) return t('recipes.emptySaved')
  return t(noFavorites.value ? 'recipes.noFavoritesText' : 'recipes.emptyText')
})

// Pedir es un efecto: en un `computed` se repetiría con cada cambio de la respuesta
function request(): void {
  page.value = browsing.value ? recipes.page(filters.value) : null
  newest.value = browsing.value ? null : recipes.page({ ...fromRoute({}), sort: '-created_at' })
  favorites.value = browsing.value ? null : recipes.page({ ...fromRoute({}), favorite: true })
}
watch(() => route.fullPath, request, { immediate: true })
watch(
  () => connection.offline,
  (offline) => !offline && request(),
)

/** Cambia lo que se ve. Salvo al pasar de página, se empieza por la primera. */
function show(change: Partial<RecipeFilters>): void {
  void router.push({ name: 'recipes', query: toRoute({ ...filters.value, page: 1, ...change }) })
}

function retry(): void {
  request()
  void catalog.loadCategories()
  void catalog.loadTags()
}

function search(q: string): void {
  if (q || browsing.value) show({ q, sort: '' })
}
</script>

<template>
  <div class="stage" :class="{ 'stage--browsing': browsing }">
    <div class="stage__search">
      <div class="stage__hero" :inert="browsing">
        <div>
          <AppLogo :size="92" class="mb-5" />
          <h1 v-if="!browsing" class="stage__title mb-7">
            {{ firstName ? $t('home.titleName', { name: firstName }) : $t('home.title') }}
          </h1>
        </div>
      </div>
      <SearchField :value="filters.q" @search="search" />
    </div>

    <div v-if="!browsing" class="stage__start">
      <nav class="d-flex flex-wrap justify-center ga-2" :aria-label="$t('nav.categories')">
        <v-chip
          v-for="item in suggestions"
          :key="item.id"
          :to="{ name: 'recipes', query: toRoute({ category: item.slug }) }"
          :prepend-icon="categoryStyle(item.icon).icon"
          :text="item.name"
          size="large"
          variant="tonal"
          color="primary"
        />
      </nav>
    </div>

    <template v-if="!browsing">
      <ErrorState v-if="newest?.error && !newest.data" :error="newest.error" class="mt-10" @retry="retry" />
      <v-empty-state
        v-else-if="noRecipes"
        :icon="mdiPotSteamOutline"
        :title="$t('home.emptyTitle')"
        :text="$t('home.emptyText')"
        class="mt-6"
      />
      <template v-else>
        <section v-for="shelf in shelves" :key="shelf.title" class="mt-12" :aria-label="shelf.title">
          <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-4">
            <h2 class="text-headline-small font-weight-bold">{{ shelf.title }}</h2>
            <v-btn variant="text" color="primary" :to="{ name: 'recipes', query: shelf.query }">{{ shelf.all }}</v-btn>
          </div>
          <div class="grid" :aria-busy="!shelf.recipes">
            <template v-if="shelf.recipes">
              <RecipeCard v-for="recipe in shelf.recipes" :key="recipe.id" :recipe="recipe" />
            </template>
            <template v-else>
              <v-skeleton-loader v-for="n in 6" :key="n" type="image, article" class="rounded-xl" />
            </template>
          </div>
        </section>
      </template>
    </template>

    <section v-if="browsing" class="stage__results" :aria-busy="page?.loading">
      <div class="d-flex flex-wrap align-center ga-3 mb-5">
        <div class="flex-grow-1">
          <h1 class="text-headline-small font-weight-bold">{{ heading }}</h1>
          <p class="text-body-medium text-medium-emphasis" role="status">
            <template v-if="results">
              {{ $t(saved ? 'recipes.countSaved' : 'recipes.count', results.meta.total) }}
              <template v-if="filters.q && place">{{ $t('recipes.inPlace', { place }) }}</template>
            </template>
            <template v-else>&nbsp;</template>
          </p>
        </div>
        <v-btn
          v-if="results?.data.length"
          :icon="compact ? mdiViewGridOutline : mdiViewListOutline"
          variant="text"
          :aria-label="$t(compact ? 'recipes.asGrid' : 'recipes.asList')"
          :title="$t(compact ? 'recipes.asGrid' : 'recipes.asList')"
          @click="compact = !compact"
        />
        <v-select
          v-if="results?.data.length"
          :model-value="filters.sort"
          :items="sortItems"
          :label="$t('recipes.sort')"
          hide-details
          class="stage__sort"
          @update:model-value="show({ sort: $event })"
        />
      </div>

      <ErrorState v-if="page?.error && !results" :error="page.error" @retry="retry" />

      <v-empty-state
        v-else-if="results && !results.data.length"
        :icon="noFavorites ? mdiHeartOutline : mdiPotSteamOutline"
        :title="$t(noFavorites && !saved ? 'recipes.noFavoritesTitle' : 'recipes.emptyTitle')"
        :text="emptyText"
        :action-text="$t('recipes.showAll')"
        to="/recetas"
      />

      <template v-else>
        <div class="grid" :class="{ 'grid--compact': compact }">
          <template v-if="results">
            <RecipeCard
              v-for="recipe in results.data"
              :key="recipe.id"
              :recipe="recipe"
              :compact="compact"
              :q="filters.q"
            />
          </template>
          <template v-else>
            <v-skeleton-loader
              v-for="n in 12"
              :key="n"
              :type="compact ? 'list-item-avatar-two-line' : 'image, article'"
              class="rounded-xl"
            />
          </template>
        </div>
        <v-pagination
          v-if="results && results.meta.last_page > 1"
          :model-value="filters.page"
          :length="results.meta.last_page"
          :total-visible="xs ? 3 : 7"
          :aria-label="$t('recipes.pages')"
          class="mt-8"
          @update:model-value="show({ page: $event })"
        />
      </template>
    </section>

    <!-- En las pantallas anchas está en el menú lateral, donde no tapa las recetas -->
    <v-btn
      v-if="smAndDown && !readOnly"
      class="stage__add"
      color="primary"
      variant="elevated"
      elevation="4"
      size="x-large"
      :icon="xs"
      :to="{ name: 'recipe-new' }"
      :aria-label="$t('recipes.add')"
    >
      <v-icon :icon="mdiPlus" :start="!xs" />
      <template v-if="!xs">{{ $t('recipes.add') }}</template>
    </v-btn>
  </div>
</template>

<style scoped>
.stage {
  --rise: 0.45s cubic-bezier(0.2, 0, 0, 1);
  max-width: 1480px;
  margin-inline: auto;
  /* Abajo queda sitio para el botón de añadir */
  padding: max(24px, 9vh) 32px 96px;
  transition: padding-top var(--rise);
}
.stage--browsing {
  padding-top: 24px;
}
.stage__search {
  max-width: 660px;
  margin-inline: auto;
  text-align: center;
}
/* Se pliega hasta desaparecer: es lo que hace subir al buscador */
.stage__hero {
  display: grid;
  grid-template-rows: 1fr;
  transition:
    grid-template-rows var(--rise),
    opacity 0.2s;
}
.stage__hero > div {
  overflow: hidden;
}
.stage--browsing .stage__hero {
  grid-template-rows: 0fr;
  opacity: 0;
}
.stage__title {
  font-size: clamp(1.75rem, 1.2rem + 2.2vw, 2.75rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.stage__start {
  max-width: 760px;
  margin: 32px auto 0;
  text-align: center;
}
.stage__results {
  margin-top: 28px;
  animation: appear 0.4s 0.1s both;
}
/* Siempre a mano, encima de la barra de navegación del móvil */
.stage__add {
  position: fixed;
  z-index: 4;
  inset-inline-end: 28px;
  bottom: calc(var(--v-layout-bottom, 0px) + 24px);
}
.stage__sort {
  flex: 0 1 260px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
  gap: 20px;
}
.grid--compact {
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
  gap: 12px;
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}
@media (max-width: 599px) {
  .stage {
    padding-inline: 16px;
  }
  .stage--browsing {
    padding-top: 16px;
  }
  .grid {
    grid-template-columns: repeat(2, 1fr);
    gap: 12px;
  }
  .grid--compact {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .stage__add {
    inset-inline-end: 16px;
    bottom: calc(var(--v-layout-bottom, 0px) + 16px);
  }
  .stage__sort {
    flex-basis: 100%;
  }
}
</style>
