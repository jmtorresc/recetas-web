<script setup lang="ts">
import {
  mdiArrowDown,
  mdiArrowUp,
  mdiDeleteOutline,
  mdiLockOutline,
  mdiMagnify,
  mdiPencilOutline,
  mdiPlus,
  mdiTagOutline,
} from '@mdi/js'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { VueDraggable } from 'vue-draggable-plus'
import { createResource, load, type Resource } from '@/api/resource'
import type { Account, Category, Source, Tag } from '@/api/types'
import ErrorState from '@/components/ErrorState.vue'
import MenuButton from '@/components/MenuButton.vue'
import MenuItem from '@/components/MenuItem.vue'
import { useAuthStore } from '@/features/auth/store'
import RowHandle from '@/features/recipes/editor/RowHandle.vue'
import { useRows } from '@/features/recipes/editor/rows'
import { toRoute } from '@/features/recipes/filters'
import { useErrorText } from '@/lib/errorText'
import { useReadOnly } from '@/lib/readOnly'
import { matches } from '@/lib/text'
import { useCatalogStore } from '@/stores/catalog'
import { useConnectionStore } from '@/stores/connection'
import { useUiStore } from '@/stores/ui'
import CategoryBadge from './CategoryBadge.vue'
import EntryDialog from './EntryDialog.vue'
import { sourceIcon, useSourceTypeName } from './sources'
import { KINDS, useOrganizeStore, type Entry, type Kind } from './store'

/** Las categorías, las etiquetas y las fuentes, para quien administra: añadir, cambiar, ordenar y eliminar. */
const { t } = useI18n()
const route = useRoute('organize')
const auth = useAuthStore()
const catalog = useCatalogStore()
const connection = useConnectionStore()
const organize = useOrganizeStore()
const ui = useUiStore()
const errorText = useErrorText()
const readOnly = useReadOnly()
const typeName = useSourceTypeName()

/** Cada lista tiene su dirección. */
const PATHS: Record<Kind, string | null> = { categories: null, tags: 'etiquetas', sources: 'fuentes' }
const kind = computed(() => KINDS.find((item) => PATHS[item] === (route.params.list || null)) ?? 'categories')
const list = computed(() => catalog[kind.value] as Resource<Entry[]>)
/** Con muchas, se busca por el nombre. Las categorías, no: se están ordenando. */
const MANY = 10
const searchable = computed(() => kind.value !== 'categories' && (list.value.data?.length ?? 0) > MANY)
const search = ref('')

const root = useTemplateRef<HTMLElement>('root')
type Row = Entry & { key: string }
const rows = computed<Row[]>({
  get: () => {
    const query = searchable.value ? (search.value ?? '') : ''
    return (list.value.data ?? []).flatMap((entry) => (matches(entry.name, query) ? { ...entry, key: entry.id } : []))
  },
  set: (moved) => void organize.reorder(moved.map(({ id }) => id)).catch(fail),
})
const { announcement, move } = useRows(rows, root)

const account = createResource<Account>()
function request(): void {
  void load(account, async () => auth.account ?? (await auth.loadAccount()))
  // Aquí se ve cuántas recetas hay de cada cosa: lo de hace un rato no vale
  void catalog.loadCategories(0)
  void catalog.loadTags(0)
  void catalog.loadSources(0)
}
request()
watch(
  () => connection.offline,
  (offline) => !offline && request(),
)
const error = computed(() => (!account.data && account.error) || (!list.value.data && list.value.error) || null)

/** Lo que se está escribiendo en el diálogo: `null`, una entrada nueva. */
const editing = ref<Entry | null>(null)
const open = ref(false)
function edit(entry: Entry | null): void {
  editing.value = entry
  open.value = true
}
function saved({ name }: Entry): void {
  if (editing.value) return
  // Que se vea dónde ha quedado, aunque se estuviera buscando otra
  search.value = ''
  ui.notify(t('organize.added', { name }), 'success')
}

async function remove(row: Row, index: number): Promise<void> {
  const { id, name, recipes_count = 0 } = row
  const accepted = await ui.confirm({
    title: t('organize.deleteTitle', { name }),
    text: t(`organize.deleteText.${kind.value}`, recipes_count),
    confirmLabel: t('organize.delete'),
    destructive: true,
  })
  if (!accepted) return
  try {
    await organize.remove(kind.value, id)
  } catch (error) {
    return fail(error)
  }
  ui.notify(t('organize.deleted', { name }))
  // La fila ya no está: el foco pasa a la que ocupa su sitio, o al botón de añadir
  await nextTick()
  const names = root.value?.querySelectorAll<HTMLElement>('.entries__name') ?? []
  ;(names[Math.min(index, names.length - 1)] ?? root.value?.querySelector<HTMLElement>('.organize__add'))?.focus()
}

function fail(error: unknown): void {
  ui.notify(errorText(error), 'error')
}

/** Lo que se dice de una entrada debajo de su nombre, y dónde se ven sus recetas. */
const typeOf = (entry: Entry) => ('type' in entry ? typeName(entry.type) : '')
const recipesOf = (entry: Entry) => {
  const { slug } = entry as Category | Tag
  if (kind.value === 'sources' || !entry.recipes_count) return undefined
  return { name: 'recipes' as const, query: toRoute(kind.value === 'tags' ? { tag: slug } : { category: slug }) }
}
</script>

<template>
  <v-empty-state
    v-if="account.data && !account.data.is_admin"
    :icon="mdiLockOutline"
    :text="$t('organize.notAdmin')"
    :action-text="$t('common.back')"
    to="/"
  >
    <template #title>
      <h1 class="text-headline-small font-weight-bold mb-2">{{ $t('organize.notAdminTitle') }}</h1>
    </template>
  </v-empty-state>

  <div v-else ref="root" class="organize">
    <h1 class="text-headline-small font-weight-bold mb-4">{{ $t('organize.title') }}</h1>
    <v-tabs :model-value="kind" color="primary" class="mb-5" :aria-label="$t('organize.title')">
      <v-tab
        v-for="item in KINDS"
        :key="item"
        :value="item"
        :to="{ name: 'organize', params: { list: PATHS[item] } }"
        class="text-none"
        @click="search = ''"
      >
        {{ $t(`organize.kinds.${item}`) }}
      </v-tab>
    </v-tabs>

    <ErrorState v-if="error" :error="error" @retry="request" />
    <div v-else-if="!account.data || !list.data" role="status">
      <span class="d-sr-only">{{ $t('common.loading') }}</span>
      <v-skeleton-loader v-for="n in 6" :key="n" type="list-item-avatar-two-line" color="transparent" />
    </div>

    <template v-else>
      <div class="d-flex flex-wrap align-center ga-4 mb-4">
        <p class="organize__hint text-body-medium text-medium-emphasis">{{ $t(`organize.hints.${kind}`) }}</p>
        <v-btn
          class="organize__add"
          color="primary"
          variant="flat"
          :prepend-icon="mdiPlus"
          :disabled="readOnly"
          @click="edit(null)"
        >
          {{ $t(`organize.add.${kind}`) }}
        </v-btn>
      </div>

      <v-text-field
        v-if="searchable"
        v-model="search"
        type="search"
        class="mb-4"
        density="comfortable"
        clearable
        hide-details
        :prepend-inner-icon="mdiMagnify"
        :label="$t('organize.search')"
      />

      <p v-if="!rows.length" class="text-body-medium text-medium-emphasis py-6" role="status">
        {{ $t(list.data.length ? 'organize.noneFound' : 'organize.empty') }}
      </p>
      <VueDraggable
        v-else
        :key="kind"
        v-model="rows"
        tag="ul"
        class="entries"
        handle=".row-handle"
        ghost-class="entries__ghost"
        :disabled="kind !== 'categories' || readOnly"
        :animation="150"
        :force-fallback="true"
        :scroll-sensitivity="80"
      >
        <li v-for="(row, index) in rows" :key="row.key" :data-key="row.key">
          <RowHandle v-if="kind === 'categories' && !readOnly" :name="row.name" @move="move(index, $event)" />
          <CategoryBadge v-if="kind === 'categories'" :icon="(row as Category).icon" />
          <v-icon
            v-else
            class="entries__icon"
            color="secondary"
            :icon="kind === 'tags' ? mdiTagOutline : sourceIcon((row as Source).type)"
          />
          <div class="entries__text">
            <button
              type="button"
              class="entries__name text-body-large"
              :disabled="readOnly"
              :aria-label="$t('organize.change', { name: row.name })"
              @click="edit(row)"
            >
              {{ row.name }}
            </button>
            <div class="entries__about text-body-small text-medium-emphasis">
              <template v-if="typeOf(row)">{{ typeOf(row) }} · </template>
              <router-link v-if="recipesOf(row)" :to="recipesOf(row)!">
                {{ $t('recipes.count', row.recipes_count ?? 0) }}
              </router-link>
              <template v-else>{{ $t('recipes.count', row.recipes_count ?? 0) }}</template>
            </div>
          </div>
          <MenuButton v-if="!readOnly" variant="text" size="44" :label="$t('organize.options', { name: row.name })">
            <MenuItem :icon="mdiPencilOutline" :title="$t('organize.edit.short')" @click="edit(row)" />
            <template v-if="kind === 'categories'">
              <MenuItem :icon="mdiArrowUp" :title="$t('editor.up')" :disabled="index === 0" @click="move(index, -1)" />
              <MenuItem
                :icon="mdiArrowDown"
                :title="$t('editor.down')"
                :disabled="index === rows.length - 1"
                @click="move(index, 1)"
              />
            </template>
            <MenuItem :icon="mdiDeleteOutline" :title="$t('organize.delete')" @click="remove(row, index)" />
          </MenuButton>
        </li>
      </VueDraggable>
      <p class="d-sr-only" role="status">{{ announcement }}</p>
    </template>

    <EntryDialog v-model="open" :kind="kind" :entry="editing" @saved="saved" />
  </div>
</template>

<style scoped>
.organize {
  max-width: 760px;
  margin-inline: auto;
  padding: 28px 24px 64px;
}
.organize__hint {
  flex: 1 1 280px;
}
.entries {
  margin: 0;
  padding: 0;
  list-style: none;
}
.entries > li {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 64px;
  padding: 8px 10px 8px 16px;
  background: rgb(var(--v-theme-surface));
}
.entries > li + li {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.entries > li:first-child {
  border-start-start-radius: 24px;
  border-start-end-radius: 24px;
}
.entries > li:last-child {
  border-end-start-radius: 24px;
  border-end-end-radius: 24px;
}
.entries > li:has(.row-handle) {
  padding-inline-start: 6px;
}
/* El hueco donde caerá la fila que se arrastra */
.entries__ghost {
  opacity: 0.35;
}
.entries__icon {
  flex: none;
  width: 40px;
}
.entries__text {
  flex: 1;
  min-width: 0;
  overflow-wrap: break-word;
}
/* De alto, lo justo para acertar con el dedo en el enlace */
.entries__about,
.entries__about a {
  display: inline-block;
  line-height: 24px;
}
.entries__about a {
  color: inherit;
}
.entries__about a:hover {
  color: rgb(var(--v-theme-primary));
}
.entries__name {
  display: block;
  max-width: 100%;
  min-height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  color: inherit;
  background: none;
  overflow-wrap: anywhere;
  text-align: start;
  cursor: pointer;
}
.entries__name:not(:disabled):hover {
  color: rgb(var(--v-theme-primary));
  text-decoration: underline;
}
.entries__name:disabled {
  cursor: default;
}
@media (max-width: 599px) {
  .organize {
    padding: 20px 16px 40px;
  }
  .organize__add {
    width: 100%;
  }
}
</style>
