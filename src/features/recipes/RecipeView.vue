<script setup lang="ts">
import {
  mdiArrowLeft,
  mdiBookOpenPageVariantOutline,
  mdiCheck,
  mdiChefHat,
  mdiClockOutline,
  mdiContentCopy,
  mdiDeleteOutline,
  mdiFilePdfBox,
  mdiFlagOutline,
  mdiGaugeLow,
  mdiImagePlusOutline,
  mdiPencilOutline,
  mdiPotSteamOutline,
  mdiPrinterOutline,
  mdiShareVariantOutline,
} from '@mdi/js'
import { computed, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { download } from '@/api/http'
import type { Resource } from '@/api/resource'
import type { Recipe, RecipeSummary } from '@/api/types'
import ErrorState from '@/components/ErrorState.vue'
import MenuButton from '@/components/MenuButton.vue'
import MenuItem from '@/components/MenuItem.vue'
import NotFoundView from '@/features/errors/NotFoundView.vue'
import { isoDay } from '@/lib/day'
import { duration } from '@/lib/duration'
import { useErrorText } from '@/lib/errorText'
import { usePageTitle } from '@/lib/pageTitle'
import { useReadOnly } from '@/lib/readOnly'
import { useCatalogStore } from '@/stores/catalog'
import { useConnectionStore } from '@/stores/connection'
import { useUiStore } from '@/stores/ui'
import CookMode from './CookMode.vue'
import FavoriteButton from './FavoriteButton.vue'
import { toRoute } from './filters'
import IngredientList from './IngredientList.vue'
import { usePersonal } from './personal'
import PersonalPanel from './PersonalPanel.vue'
import { photoAttrs } from './photos'
import PhotoViewer from './PhotoViewer.vue'
import { useProgress } from './progress'
import RecipeCover from './RecipeCover.vue'
import ServingsStepper from './ServingsStepper.vue'
import { useRecipesStore } from './store'

/** La receta entera, para leerla y para cocinarla. */
const route = useRoute('recipe')
const router = useRouter()
const i18n = useI18n()
const { t } = i18n
const ui = useUiStore()
const errorText = useErrorText()
const connection = useConnectionStore()
const recipes = useRecipesStore()
const catalog = useCatalogStore()
/** Sin conexión se lee y se cocina, pero no se cambia. */
const readOnly = useReadOnly()

const resource = shallowRef<Resource<Recipe> | null>(null)
const recipe = computed(() => resource.value?.data ?? null)
/** Lo de la cabecera: si se viene de un listado ya se sabe, y no hay que esperar para verlo. */
const summary = computed<RecipeSummary | null>(() => recipe.value ?? recipes.summary(route.params.id ?? ''))
const missing = computed(() => !recipe.value && resource.value?.error?.status === 404)
/** La página del servidor donde se denuncia, que también dice lo que no se admite. */
const reportUrl = computed(() => {
  const account = catalog.server.data?.account_url
  return account && recipe.value ? new URL(`/denunciar/${recipe.value.id}`, account).href : null
})
const progress = useProgress(recipe)
const { done, factor } = progress
const { setCooked } = usePersonal()

function load(): void {
  resource.value = recipes.recipe(route.params.id)
}
// Al salir hacia otra pantalla la ruta cambia antes de quitar esta
watch(
  () => route.params.id,
  (id) => id && load(),
  { immediate: true },
)
watch(
  () => connection.offline,
  (offline) => !offline && load(),
)
usePageTitle(() => summary.value?.title)

const facts = computed(() => {
  const value = summary.value
  if (!value) return []
  const time = (minutes: number) => {
    const { key, values } = duration(minutes)
    return t(key, values)
  }
  // Una dificultad o un tipo de fuente que aún no se conoce no se enseña mal
  const difficulty = `recipes.difficulty.${value.difficulty}`
  const source = `recipe.sources.${value.source?.type}`
  return [
    value.prep_minutes && { icon: mdiClockOutline, text: t('recipe.prep', { time: time(value.prep_minutes) }) },
    value.cook_minutes && { icon: mdiPotSteamOutline, text: t('recipe.cook', { time: time(value.cook_minutes) }) },
    value.difficulty &&
      i18n.te(difficulty) && { icon: mdiGaugeLow, text: t('recipe.difficulty', { level: t(difficulty) }) },
    value.source && {
      icon: mdiBookOpenPageVariantOutline,
      text: i18n.te(source) ? t(source, { name: value.source.name }) : value.source.name,
      href: /^https?:\/\//i.test(value.source.url ?? '') ? value.source.url! : undefined,
    },
  ].filter((fact) => !!fact)
})
const url = computed(() => new URL(router.resolve({ name: 'recipe', params: route.params }).href, location.href).href)

/**
 * Lo que se abre a pantalla completa va en la dirección, con por dónde va (desde 1): con «atrás» se
 * cierra y al recargar se sigue donde estaba.
 */
function useInUrl(name: 'paso' | 'foto', total: () => number | undefined) {
  const shown = computed<number | null>({
    get() {
      const value = Number(route.query[name])
      return Number.isInteger(value) && value >= 1 && value <= (total() ?? 0) ? value : null
    },
    set(value) {
      const back = window.history.state?.back as string | null | undefined
      if (value === null && back === route.path) router.back()
      else {
        const to = { name: 'recipe' as const, params: route.params, query: value === null ? {} : { [name]: value } }
        void (shown.value === null ? router.push(to) : router.replace(to))
      }
    },
  })
  return shown
}
const cooking = useInUrl('paso', () => recipe.value?.steps.length)
const photo = useInUrl('foto', () => recipe.value?.images.length)

const photoLabel = (index: number) => {
  const { alt } = recipe.value!.images[index]!
  return alt ? t('photos.openNamed', { name: alt }) : t('photos.open', { n: index + 1 })
}

/** Sin conexión puede faltar alguna: mejor un hueco liso que el icono de imagen rota. */
const hideBroken = (event: Event) => (event.target as HTMLElement).classList.add('d-none')

/** Se sigue por el primer paso sin hacer. */
function cook(): void {
  const next = recipe.value!.steps.findIndex((step) => !done.has(step.id))
  cooking.value = Math.max(next, 0) + 1
}

/** Al terminar de cocinarla es cuando se cae en apuntarlo. */
function onFinished(): void {
  if (readOnly.value || recipe.value!.personal.last_cooked_on === isoDay()) return
  ui.notify(t('personal.finished'), undefined, {
    label: t('personal.markCooked'),
    run: () => void (recipe.value && setCooked(recipe.value, isoDay(), true)),
  })
}

function toggle(id: string): void {
  if (!done.delete(id)) done.add(id)
}

function goBack(): void {
  // Se vuelve a la búsqueda de la que se viene, tal como estaba
  if (window.history.state?.back) router.back()
  else void router.push({ name: 'recipes' })
}

async function share(): Promise<void> {
  if (navigator.share) {
    // Cancelar no es un fallo
    await navigator.share({ title: recipe.value!.title, url: url.value }).catch(() => undefined)
    return
  }
  try {
    await navigator.clipboard.writeText(url.value)
    ui.notify(t('recipe.linkCopied'))
  } catch {
    ui.notify(url.value)
  }
}

function print(): void {
  window.print()
}

/** La ficha la compone el servidor, con las cantidades que se estén viendo. */
const exporting = shallowRef(false)
async function exportPdf(): Promise<void> {
  const { id, title } = recipe.value!
  if (exporting.value) return
  exporting.value = true
  try {
    const file = await download(`recipes/${id}/pdf`, { factor: factor.value === 1 ? undefined : factor.value })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(file)
    // Lo que no admite el nombre de un fichero, fuera
    link.download = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'receta'}.pdf`
    link.click()
    // El navegador ya tiene el fichero: la dirección no hace falta más
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
  } catch (error) {
    ui.notify(errorText(error), 'error')
  } finally {
    exporting.value = false
  }
}

async function remove(): Promise<void> {
  const { id, title } = recipe.value!
  const sure = await ui.confirm({
    title: t('recipe.deleteTitle', { title }),
    text: t('recipe.deleteText'),
    confirmLabel: t('recipe.delete'),
    destructive: true,
  })
  if (!sure) return
  try {
    await recipes.remove(id)
  } catch (error) {
    ui.notify(errorText(error), 'error')
    return
  }
  goBack()
  ui.notify(t('recipe.deleted', { title }), undefined, { label: t('common.undo'), run: () => void restore(id) })
}

async function restore(id: string): Promise<void> {
  try {
    await recipes.restore(id)
    await router.push({ name: 'recipe', params: { id } })
  } catch (error) {
    // Ya no está en ningún listado: sin esto no habría otra forma de recuperarla
    ui.notify(errorText(error), 'error', { label: t('common.retry'), run: () => void restore(id) })
  }
}
</script>

<template>
  <NotFoundView v-if="missing" />
  <div v-else class="recipe" :aria-busy="resource?.loading">
    <v-btn class="recipe__back no-print" variant="text" color="primary" :prepend-icon="mdiArrowLeft" @click="goBack">
      {{ $t('recipe.back') }}
    </v-btn>

    <ErrorState
      v-if="resource?.error && !recipe"
      page
      :error="resource.error"
      :offline-text="$t('recipe.notSaved')"
      @retry="load"
    />

    <div v-else-if="!summary" role="status">
      <span class="d-sr-only">{{ $t('common.loading') }}</span>
      <v-skeleton-loader type="heading, paragraph, image" color="transparent" />
    </div>

    <article v-else>
      <header class="recipe__header">
        <div class="recipe__summary">
          <v-chip
            v-if="summary.category"
            :to="{ name: 'recipes', query: toRoute({ category: summary.category.slug }) }"
            :text="summary.category.name"
            color="primary"
            variant="tonal"
            class="mb-3"
          />
          <h1 class="recipe__title">{{ summary.title }}</h1>
          <p v-if="summary.description" class="recipe__description mt-3">{{ summary.description }}</p>
          <ul v-if="facts.length" class="recipe__facts text-body-medium mt-4">
            <li v-for="fact in facts" :key="fact.text">
              <v-icon :icon="fact.icon" size="20" color="secondary" />
              <a v-if="fact.href" :href="fact.href" target="_blank" rel="noopener noreferrer">{{ fact.text }}</a>
              <template v-else>{{ fact.text }}</template>
            </li>
          </ul>
          <ul v-if="summary.tags.length" class="recipe__tags mt-4" :aria-label="$t('recipe.tags')">
            <li v-for="tag in summary.tags" :key="tag.id">
              <v-chip
                size="small"
                variant="outlined"
                :to="{ name: 'recipes', query: toRoute({ tag: tag.slug }) }"
                :text="tag.name"
              />
            </li>
          </ul>
          <div class="recipe__actions no-print mt-6">
            <template v-if="recipe">
              <v-btn
                v-if="recipe.steps.length"
                size="large"
                color="primary"
                variant="flat"
                :prepend-icon="mdiChefHat"
                @click="cook"
              >
                {{ $t('recipe.startCooking') }}
              </v-btn>
              <v-btn variant="tonal" color="primary" icon size="48" :aria-label="$t('recipe.share')" @click="share">
                <v-icon :icon="mdiShareVariantOutline" />
                <v-tooltip activator="parent" location="bottom" :text="$t('recipe.share')" aria-hidden="true" />
              </v-btn>
              <v-btn variant="tonal" color="primary" icon size="48" :aria-label="$t('recipe.print')" @click="print">
                <v-icon :icon="mdiPrinterOutline" />
                <v-tooltip activator="parent" location="bottom" :text="$t('recipe.print')" aria-hidden="true" />
              </v-btn>
              <v-btn
                v-if="recipe.can_edit && !readOnly"
                variant="tonal"
                color="primary"
                icon
                size="48"
                :to="{ name: 'recipe-edit', params: { id: recipe.id } }"
                :aria-label="$t('recipe.edit')"
              >
                <v-icon :icon="mdiPencilOutline" />
                <v-tooltip activator="parent" location="bottom" :text="$t('recipe.edit')" aria-hidden="true" />
              </v-btn>
              <MenuButton v-if="!readOnly" variant="tonal" color="primary" size="48" :label="$t('recipe.options')">
                <MenuItem
                  :icon="mdiFilePdfBox"
                  :title="$t('recipe.exportPdf')"
                  :disabled="exporting"
                  @click="exportPdf"
                />
                <MenuItem
                  :icon="mdiContentCopy"
                  :title="$t('recipe.duplicate')"
                  :to="{ name: 'recipe-new', query: { desde: recipe.id } }"
                />
                <MenuItem
                  v-if="recipe.can_edit"
                  :icon="mdiDeleteOutline"
                  :title="$t('recipe.delete')"
                  @click="remove"
                />
                <MenuItem v-else-if="reportUrl" :icon="mdiFlagOutline" :title="$t('recipe.report')" :href="reportUrl" />
              </MenuButton>
            </template>
          </div>
        </div>
        <div class="recipe__media no-print">
          <button
            v-if="recipe?.images.length"
            type="button"
            class="recipe__cover recipe__cover--photo"
            :data-cover="recipe.id"
            :aria-label="photoLabel(0)"
            @click="photo = 1"
          >
            <RecipeCover :recipe="recipe" sizes="(max-width: 959px) 100vw, 480px" />
          </button>
          <div v-else class="recipe__cover" :class="{ 'recipe__cover--photo': summary.cover }" :data-cover="summary.id">
            <RecipeCover :recipe="summary" sizes="(max-width: 959px) 100vw, 480px" />
            <v-btn
              v-if="recipe?.can_edit && !readOnly"
              class="recipe__add-photo"
              color="surface"
              variant="flat"
              :prepend-icon="mdiImagePlusOutline"
              :to="{ name: 'recipe-edit', params: { id: recipe.id } }"
            >
              {{ $t('photos.add') }}
            </v-btn>
          </div>
          <FavoriteButton :recipe="summary" size="48" class="recipe__favorite" />
          <ul v-if="recipe && recipe.images.length > 1" class="recipe__photos" :aria-label="$t('photos.title')">
            <li v-for="(item, index) in recipe.images.slice(1)" :key="item.id">
              <button type="button" :aria-label="photoLabel(index + 1)" @click="photo = index + 2">
                <img v-bind="photoAttrs(item, '96px')" alt="" loading="lazy" @error="hideBroken" />
              </button>
            </li>
          </ul>
        </div>
      </header>

      <div v-if="!recipe" role="status" class="mt-8">
        <span class="d-sr-only">{{ $t('common.loading') }}</span>
        <v-skeleton-loader type="heading, paragraph, paragraph" color="transparent" />
      </div>
      <template v-else>
        <PersonalPanel :recipe="recipe" />

        <div class="recipe__body">
          <section class="recipe__ingredients" aria-labelledby="ingredientes">
            <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-3">
              <h2 id="ingredientes" class="text-title-large font-weight-bold">{{ $t('recipe.ingredients') }}</h2>
              <ServingsStepper v-if="recipe.ingredients.length" v-model="factor" :servings="recipe.servings" />
            </div>
            <IngredientList v-if="recipe.ingredients.length" :ingredients="recipe.ingredients" :progress="progress" />
            <p v-else class="text-medium-emphasis">{{ $t('recipe.noIngredients') }}</p>
          </section>

          <section class="recipe__steps" aria-labelledby="preparacion">
            <div class="d-flex flex-wrap align-center justify-space-between ga-2 mb-4 recipe__steps-head">
              <h2 id="preparacion" class="text-title-large font-weight-bold">{{ $t('recipe.steps') }}</h2>
              <v-btn v-if="done.size" class="no-print" variant="text" color="primary" @click="done.clear()">
                {{ $t('recipe.uncheckAll') }}
              </v-btn>
            </div>
            <p v-if="factor !== 1 && recipe.steps.length" class="recipe__note text-body-medium mb-4">
              {{ $t('recipe.stepsNotScaled') }}
            </p>
            <ol v-if="recipe.steps.length">
              <li v-for="(step, index) in recipe.steps" :key="step.id" :class="{ 'is-done': done.has(step.id) }">
                <v-btn
                  icon
                  size="40"
                  :variant="done.has(step.id) ? 'flat' : 'tonal'"
                  color="primary"
                  class="recipe__number"
                  :aria-label="$t('recipe.stepDone', { n: index + 1 })"
                  :aria-pressed="done.has(step.id)"
                  @click="toggle(step.id)"
                >
                  <v-icon v-if="done.has(step.id)" :icon="mdiCheck" />
                  <template v-else>{{ index + 1 }}</template>
                </v-btn>
                <p>{{ step.text }}</p>
              </li>
            </ol>
            <p v-else class="text-medium-emphasis">{{ $t('recipe.noSteps') }}</p>
          </section>
        </div>

        <CookMode
          v-if="recipe.steps.length"
          v-model="cooking"
          :recipe="recipe"
          :progress="progress"
          @finished="onFinished"
        />
        <PhotoViewer v-if="recipe.images.length" v-model="photo" :photos="recipe.images" :title="recipe.title" />
      </template>
    </article>
  </div>
</template>

<style scoped>
.recipe {
  max-width: 1180px;
  margin-inline: auto;
  padding: 16px 32px 56px;
}
.recipe__back {
  margin: 0 0 12px -12px;
}
.recipe__header {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(280px, 42%);
  gap: 40px;
  align-items: center;
}
.recipe__title {
  font-size: clamp(1.75rem, 1.2rem + 2vw, 2.75rem);
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: -0.02em;
  overflow-wrap: break-word;
  text-wrap: balance;
}
.recipe__description {
  font-size: 1.0625rem;
  line-height: 1.55;
  white-space: pre-line;
}
.recipe__facts,
.recipe__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  margin-bottom: 0;
  padding: 0;
  list-style: none;
}
.recipe__facts li {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
.recipe__facts a {
  color: inherit;
}
.recipe__tags {
  gap: 8px;
}
.recipe__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  min-height: 48px;
}
.recipe__media {
  position: relative;
  min-width: 0;
}
.recipe__favorite {
  top: 14px;
  inset-inline-end: 14px;
}
.recipe__cover {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 28px;
  background: none;
  aspect-ratio: 16 / 10;
}
.recipe__cover--photo {
  aspect-ratio: 4 / 3;
}
.recipe__cover--photo,
.recipe__photos button {
  cursor: zoom-in;
}
.recipe__add-photo {
  position: absolute;
  inset-inline-end: 16px;
  bottom: 16px;
}
.recipe__photos {
  display: flex;
  gap: 10px;
  /* Sitio para el contorno del foco, que el desplazamiento recortaría */
  margin: 6px -4px 0;
  padding: 4px;
  overflow-x: auto;
  list-style: none;
}
.recipe__photos button {
  display: block;
  width: 88px;
  height: 66px;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 14px;
  background: rgb(var(--v-theme-surface-variant));
}
.recipe__photos img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.recipe__body {
  display: grid;
  grid-template-columns: minmax(300px, 38%) minmax(0, 1fr);
  gap: 48px;
  align-items: start;
  margin-top: 32px;
}
.recipe__ingredients {
  position: sticky;
  top: calc(var(--v-layout-top, 64px) + 20px);
  max-height: calc(100dvh - var(--v-layout-top, 64px) - 40px);
  padding: 24px;
  overflow-y: auto;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 28px;
  background: rgb(var(--v-theme-surface));
}
.recipe__steps {
  padding-top: 24px;
}
.recipe__steps-head {
  min-height: 40px;
}
.recipe__note {
  padding: 12px 18px;
  border-radius: 16px;
  color: rgb(var(--v-theme-on-surface-variant));
  background: rgb(var(--v-theme-surface-variant));
}
.recipe__steps ol {
  margin: 0;
  padding: 0;
  list-style: none;
}
.recipe__steps li {
  display: flex;
  gap: 18px;
  padding-block: 12px;
}
.recipe__steps li p {
  max-width: 68ch;
  padding-top: 7px;
  font-size: 1.0625rem;
  line-height: 1.6;
  overflow-wrap: break-word;
  white-space: pre-line;
}
.recipe__steps .is-done p {
  color: rgba(var(--v-theme-on-background), var(--v-medium-emphasis-opacity));
  text-decoration: line-through;
}
.recipe__number {
  flex: none;
  font-weight: 700;
}
@media screen and (max-width: 959px) {
  .recipe {
    padding: 8px 16px 40px;
  }
  .recipe__header {
    display: flex;
    flex-direction: column-reverse;
    gap: 20px;
    align-items: stretch;
  }
  /* Caben los cinco botones en una fila */
  .recipe__actions {
    gap: 8px;
  }
  .recipe__cover:not(.recipe__cover--photo) {
    aspect-ratio: 21 / 9;
  }
  .recipe__body {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    margin-top: 20px;
  }
  .recipe__ingredients {
    position: static;
    max-height: none;
    padding: 20px 16px;
  }
}
/* En papel, sin marcas: las dos columnas y los pasos numerados */
@media print {
  .recipe {
    max-width: none;
    padding: 0;
  }
  .recipe__header {
    display: block;
  }
  .recipe__title {
    font-size: 20pt;
  }
  .recipe__body {
    grid-template-columns: 38% minmax(0, 1fr);
    gap: 24px;
    margin-top: 20px;
  }
  .recipe__ingredients {
    position: static;
    max-height: none;
    padding: 0;
    overflow: visible;
    border: 0;
  }
  .recipe__steps {
    padding-top: 0;
    counter-reset: step;
  }
  .recipe__steps li {
    break-inside: avoid;
    padding-block: 4px;
  }
  .recipe__steps li p {
    padding-top: 0;
    font-size: 11pt;
    line-height: 1.45;
  }
  .recipe__steps li p::before {
    counter-increment: step;
    content: counter(step) '. ';
    font-weight: 700;
  }
  .recipe__number {
    display: none;
  }
  .recipe__steps .is-done p {
    color: inherit;
    text-decoration: none;
  }
}
</style>
