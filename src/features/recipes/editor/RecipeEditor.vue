<script setup lang="ts">
import { mdiHistory } from '@mdi/js'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  shallowRef,
  toRef,
  useTemplateRef,
  watch,
} from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import { ApiError } from '@/api/error'
import type { Recipe } from '@/api/types'
import { duration } from '@/lib/duration'
import { usePageTitle } from '@/lib/pageTitle'
import { matches } from '@/lib/text'
import { useFormErrors } from '@/lib/useFormErrors'
import { uuid7 } from '@/lib/uuid'
import { useCatalogStore } from '@/stores/catalog'
import { useUiStore } from '@/stores/ui'
import { categoryStyle } from '../categories'
import { useRecipesStore } from '../store'
import { forgetDraft, readDraft, writeDraft } from './draft'
import { copyOf, emptyForm, fromRecipe, toRequest, type Outgoing, type RecipeForm } from './form'
import IngredientRows from './IngredientRows.vue'
import PhotoRows from './PhotoRows.vue'
import { readLine } from './reading'
import SourceField from './SourceField.vue'
import StepRows from './StepRows.vue'
import { useUploads } from './uploads'

/** Escribir una receta: nueva, la que se cambia (`recipe`) o una copia suya (`copy`). */
const { recipe, copy } = defineProps<{ recipe: Recipe | null; copy: boolean }>()

const { t } = useI18n()
const router = useRouter()
const ui = useUiStore()
const catalog = useCatalogStore()
const recipes = useRecipesStore()
const root = useTemplateRef('root')
const titleField = useTemplateRef('titleField')

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
const editing = recipe !== null && !copy
/** El identificador de una receta nueva lo pone la web: si se corta al guardar, repetirlo no la duplica. */
const id = editing ? recipe.id : uuid7()
const title = t(editing ? 'editor.editTitle' : copy && recipe ? 'editor.copyTitle' : 'editor.newTitle')
usePageTitle(title)

const initial = (): RecipeForm =>
  !recipe ? emptyForm() : editing ? fromRecipe(recipe) : copyOf(recipe, t('editor.copyName', { title: recipe.title }))

// Lo que quedó a medias en este navegador
const draftKey = editing ? recipe.id : recipe ? `copy-${recipe.id}` : 'new'
const draft = readDraft(draftKey)
const recovered = ref(draft !== null)
const version = ref(draft?.version ?? recipe?.version ?? 0)
const form = reactive(draft?.form ?? initial())
const uploads = useUploads(toRef(form, 'photos'))
const unsent = computed(() => form.photos.some((row) => !row.image))

const original = shallowRef(JSON.stringify(toRequest(initial()).body))
const outgoing = computed(() => toRequest(form))
const dirty = computed(() => unsent.value || JSON.stringify(outgoing.value.body) !== original.value)

let timer: ReturnType<typeof setTimeout> | undefined
function keepDraft(): void {
  clearTimeout(timer)
  if (dirty.value) writeDraft(draftKey, { version: version.value, form })
  else forgetDraft(draftKey)
}
watch(outgoing, () => {
  clearTimeout(timer)
  timer = setTimeout(keepDraft, 500)
})

function discardDraft(): void {
  uploads.forgetAll()
  Object.assign(form, initial())
  version.value = recipe?.version ?? 0
  recovered.value = false
}

// --- Guardar ---

const { saving, errorsOf, submit } = useFormErrors()
/** Lo último que se ha enviado: un error deja de verse en cuanto se corrige lo que señala. */
const sent = shallowRef<Outgoing | null>(null)
const untitled = ref(false)

function errorsAt(field: keyof Outgoing['body']): string[] {
  const same = JSON.stringify(sent.value?.body[field]) === JSON.stringify(outgoing.value.body[field])
  return sent.value && same ? errorsOf(field) : []
}

const rowErrors = (list: 'images' | 'ingredients' | 'steps') => (key: string) => {
  const before = sent.value?.rows[list].indexOf(key) ?? -1
  const now = outgoing.value.rows[list].indexOf(key)
  if (before < 0 || now < 0) return []
  const [was, is] = [sent.value!.body[list]![before]!, outgoing.value.body[list]![now]!]
  return JSON.stringify(was) === JSON.stringify(is)
    ? Object.keys(was).flatMap((field) => errorsOf(`${list}.${before}.${field}`))
    : []
}
const tagErrors = computed(() => {
  const each = outgoing.value.body.tags?.flatMap((_, index) => errorsOf(`tags.${index}`)) ?? []
  return JSON.stringify(sent.value?.body.tags) === JSON.stringify(outgoing.value.body.tags)
    ? [...errorsOf('tags'), ...each]
    : []
})
const titleErrors = computed(() =>
  untitled.value && !form.title.trim() ? [t('editor.titleRequired')] : errorsAt('title'),
)

const isConflict = (error: unknown) => error instanceof ApiError && error.code === 'conflict'

async function send(): Promise<Recipe | null> {
  const { body } = outgoing.value
  if (!editing) {
    try {
      return await recipes.create({ id, ...body })
    } catch (error) {
      // Ya se había creado, pero la respuesta no llegó
      if (!isConflict(error)) throw error
      return recipes.update(id, body)
    }
  }
  try {
    return await recipes.update(id, { ...body, version: version.value })
  } catch (error) {
    if (!isConflict(error)) throw error
    const overwrite = await ui.confirm({
      title: t('editor.conflictTitle'),
      text: t('editor.conflictText'),
      confirmLabel: t('editor.conflictConfirm'),
      destructive: true,
    })
    if (!overwrite) return null
    // Las filas que la otra persona haya quitado se crean de nuevo
    const latest = await recipes.fetchRecipe(id)
    const known = new Set([...latest.ingredients, ...latest.steps].map((row) => row.id))
    for (const row of [...form.ingredients, ...form.steps]) if ('id' in row && !known.has(row.id!)) delete row.id
    // Las fotos que haya quitado ya no existen; las que se acaban de subir aún no son de ninguna receta
    const gone = new Set(recipe.images.map((image) => image.id))
    for (const image of latest.images) gone.delete(image.id)
    form.photos = form.photos.filter((row) => !gone.has(row.image?.id ?? ''))
    return recipes.update(id, { ...toRequest(form).body, version: latest.version })
  }
}

let leaving = false
async function save(): Promise<void> {
  if (saving.value) return
  untitled.value = true
  if (!form.title.trim()) return focusError()

  let saved: Recipe | null = null
  const done = await submit(async () => {
    await uploads.settled()
    if (unsent.value) throw new ApiError(0, 'photos', t('photos.unsent'))
    await Promise.all(form.ingredients.flatMap((row) => (row.kind === 'line' ? [readLine(row)] : [])))
    sent.value = outgoing.value
    saved = await send()
  })
  if (!done) return focusError()
  if (!saved) return

  leaving = true
  clearTimeout(timer)
  forgetDraft(draftKey)
  ui.notify(t(editing ? 'editor.saved' : 'editor.created'), 'success')
  const target = { name: 'recipe' as const, params: { id } }
  if (window.history.state?.back === router.resolve(target).fullPath) router.back()
  else void router.replace(target)
}

/** Lleva a lo primero que hay que corregir. */
async function focusError(): Promise<void> {
  await nextTick()
  root.value
    ?.querySelector<HTMLElement>('.v-input--error input, .v-input--error textarea, [role=alert] + button')
    ?.focus()
}

// --- Salir ---

function cancel(): void {
  if (window.history.state?.back) router.back()
  else void router.replace(editing ? { name: 'recipe', params: { id } } : { name: 'recipes' })
}

onBeforeRouteLeave(async () => {
  if (leaving || !dirty.value) return true
  const discard = await ui.confirm({
    title: t('editor.leaveTitle'),
    text: t('editor.leaveText'),
    confirmLabel: t('editor.leaveConfirm'),
    destructive: true,
  })
  if (discard) {
    clearTimeout(timer)
    leaving = true
    forgetDraft(draftKey)
  }
  return discard
})

function onUnload(event: BeforeUnloadEvent): void {
  if (leaving || !dirty.value) return
  keepDraft()
  event.preventDefault()
}

function onKey(event: KeyboardEvent): void {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    if (!ui.confirmation) void save()
  }
}

onMounted(() => {
  void catalog.loadForEditing()
  // El `autofocus` de Vuetify lo repite un momento después, y se lo quita a quien ya escribe en otro campo
  if (!editing) titleField.value?.focus()
  window.addEventListener('beforeunload', onUnload)
  window.addEventListener('pagehide', keepDraftOnHide)
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('beforeunload', onUnload)
  window.removeEventListener('pagehide', keepDraftOnHide)
  window.removeEventListener('keydown', onKey)
})
function keepDraftOnHide(): void {
  if (!leaving) keepDraft()
}

// --- Campos ---

const categories = computed(() => catalog.categories.data ?? [])
const tagNames = computed(() => catalog.tags.data?.map((tag) => tag.name) ?? [])

/** «90» son «1 h 30 min»: se dice cuando pasa de una hora. */
function timeHint(minutes: number | null): string {
  if (!minutes || minutes < 60) return ''
  const { key, values } = duration(minutes)
  return t(key, values)
}

function onFound(servings: number | null, notes: string[]): void {
  form.servings ??= servings
  if (notes.length) form.description = [form.description.trim(), ...notes].filter(Boolean).join('\n')
}
</script>

<template>
  <div ref="root" class="editor">
    <h1 class="text-headline-small font-weight-bold mb-4">{{ title }}</h1>

    <v-alert v-if="recovered" type="info" variant="tonal" class="mb-4" :icon="mdiHistory" role="status">
      {{ $t('editor.recovered') }}
      <template #append>
        <v-btn variant="text" @click="discardDraft">{{ $t('editor.discardDraft') }}</v-btn>
      </template>
    </v-alert>

    <section class="editor__card editor__general" :aria-label="$t('editor.general')">
      <div class="editor__main">
        <v-text-field
          ref="titleField"
          v-model="form.title"
          class="editor__title"
          :label="$t('editor.title')"
          maxlength="150"
          hide-details="auto"
          :error-messages="titleErrors"
        />
        <v-textarea
          v-model="form.description"
          variant="outlined"
          :label="$t('editor.description')"
          rows="3"
          auto-grow
          maxlength="2000"
          hide-details="auto"
          :error-messages="errorsAt('description')"
        />
        <v-combobox
          v-model="form.tags"
          :items="tagNames"
          variant="outlined"
          :label="$t('editor.tags')"
          :hint="$t('editor.tagsHint')"
          multiple
          chips
          closable-chips
          hide-selected
          hide-details="auto"
          :delimiters="[',']"
          :custom-filter="matches"
          :error-messages="tagErrors"
        />
      </div>
      <div class="editor__facts">
        <v-select
          v-model="form.category_id"
          class="editor__wide"
          :items="categories"
          item-title="name"
          item-value="id"
          clearable
          hide-details="auto"
          :label="$t('editor.category')"
          :error-messages="errorsAt('category_id')"
        >
          <template #item="{ item, props }">
            <v-list-item v-bind="props" :prepend-icon="categoryStyle(item.icon).icon" />
          </template>
        </v-select>
        <div class="editor__wide">
          <SourceField v-model="form.source_id" hide-details="auto" :error-messages="errorsAt('source_id')" />
        </div>
        <v-number-input
          v-model="form.servings"
          class="editor__wide"
          variant="outlined"
          density="comfortable"
          :label="$t('recipe.servings')"
          :min="1"
          :max="999"
          control-variant="split"
          hide-details="auto"
          :error-messages="errorsAt('servings')"
        />
        <v-number-input
          v-for="field in ['prep_minutes', 'cook_minutes'] as const"
          :key="field"
          v-model="form[field]"
          variant="outlined"
          density="comfortable"
          :label="$t(`editor.${field}`)"
          :min="0"
          :max="10080"
          control-variant="hidden"
          suffix="min"
          persistent-placeholder
          hide-details="auto"
          persistent-hint
          :hint="timeHint(form[field])"
          :error-messages="errorsAt(field)"
        />
        <v-btn-toggle
          v-model="form.difficulty"
          class="editor__wide"
          divided
          variant="outlined"
          color="primary"
          :aria-label="$t('editor.difficulty')"
        >
          <v-btn v-for="level in DIFFICULTIES" :key="level" :value="level" class="flex-grow-1">
            {{ $t(`recipes.difficulty.${level}`) }}
          </v-btn>
        </v-btn-toggle>
      </div>
    </section>

    <section class="editor__card editor__photos" aria-labelledby="fotos">
      <h2 id="fotos" class="text-title-large font-weight-bold mb-3">{{ $t('photos.title') }}</h2>
      <v-alert
        v-if="errorsAt('images').length"
        type="error"
        variant="tonal"
        class="mb-3"
        :text="errorsAt('images')[0]"
      />
      <PhotoRows v-model="form.photos" :uploads="uploads" :errors-of="rowErrors('images')" />
    </section>

    <div class="editor__lists">
      <section class="editor__card" aria-labelledby="ingredientes">
        <h2 id="ingredientes" class="text-title-large font-weight-bold mb-3">{{ $t('recipe.ingredients') }}</h2>
        <v-alert
          v-if="errorsAt('ingredients').length"
          type="error"
          variant="tonal"
          class="mb-3"
          :text="errorsAt('ingredients')[0]"
        />
        <IngredientRows v-model="form.ingredients" :errors-of="rowErrors('ingredients')" @found="onFound" />
      </section>
      <section class="editor__card" aria-labelledby="preparacion">
        <h2 id="preparacion" class="text-title-large font-weight-bold mb-3">{{ $t('recipe.steps') }}</h2>
        <v-alert
          v-if="errorsAt('steps').length"
          type="error"
          variant="tonal"
          class="mb-3"
          :text="errorsAt('steps')[0]"
        />
        <StepRows v-model="form.steps" :errors-of="rowErrors('steps')" />
      </section>
    </div>

    <div class="editor__bar">
      <span class="text-body-medium text-medium-emphasis flex-grow-1" role="status">
        {{ dirty ? $t('editor.unsaved') : '' }}
      </span>
      <v-btn variant="text" size="large" @click="cancel">{{ $t('common.cancel') }}</v-btn>
      <v-btn variant="flat" size="large" color="primary" :loading="saving" @click="save">{{ $t('editor.save') }}</v-btn>
    </div>
  </div>
</template>

<style scoped>
.editor {
  max-width: 1280px;
  margin-inline: auto;
  padding: 24px 32px 0;
}
.editor__card {
  padding: 24px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 28px;
  background: rgb(var(--v-theme-surface));
}
.editor__general {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  gap: 28px;
  align-items: start;
}
.editor__main {
  display: grid;
  gap: 18px;
}
.editor__title :deep(input) {
  /* En el móvil, un título largo cabe mejor algo más pequeño */
  font-size: clamp(1.125rem, 0.85rem + 1.3vw, 1.375rem);
  font-weight: 700;
}
.editor__facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px 12px;
  align-items: start;
}
.editor__wide {
  grid-column: 1 / -1;
}
.editor__lists {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 20px;
  align-items: start;
}
.editor__photos,
.editor__lists {
  margin-top: 20px;
}
/* Al llegar a un campo con el tabulador, que la barra de guardar no lo tape */
:global(html:has(.editor__bar)) {
  scroll-padding-block: 80px 96px;
}
/* Guardar está siempre a mano, por larga que sea la receta */
.editor__bar {
  position: sticky;
  z-index: 5;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 20px -32px 0;
  padding: 12px 32px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  background: rgb(var(--v-theme-background));
}
@media (max-width: 959px) {
  .editor {
    padding: 16px 16px 0;
  }
  .editor__general,
  .editor__lists {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .editor__photos,
  .editor__lists {
    margin-top: 16px;
  }
  .editor__card {
    padding: 20px 16px;
  }
  .editor__bar {
    margin-inline: -16px;
    padding-inline: 16px;
  }
}
</style>
