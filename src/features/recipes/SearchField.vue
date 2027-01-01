<script setup lang="ts">
import {
  mdiFoodAppleOutline,
  mdiHistory,
  mdiMagnify,
  mdiShapeOutline,
  mdiSilverwareForkKnife,
  mdiTagOutline,
} from '@mdi/js'
import { computed, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'
import { useRouter } from 'vue-router'
import MarkedText from './MarkedText.vue'
import { forgetSearches, recentSearches, rememberSearch, suggest, type Suggestion } from './suggestions'

/**
 * El buscador principal. Busca al enviarlo; al borrarlo vuelve a lo que hubiera sin buscar. Debajo propone las
 * últimas búsquedas o, mientras se escribe, recetas, ingredientes, categorías y etiquetas.
 */
const { value } = defineProps<{ value: string }>()
const emit = defineEmits<{ search: [q: string] }>()
const router = useRouter()

const TYPING_PAUSE_MS = 200
const ICONS = {
  recent: mdiHistory,
  recipe: mdiSilverwareForkKnife,
  ingredient: mdiFoodAppleOutline,
  category: mdiShapeOutline,
  tag: mdiTagOutline,
}

const id = useId()
const form = ref<HTMLFormElement>()
/** Vuetify pone `null` al borrar. */
const text = ref<string | null>(value)
const written = computed(() => (text.value ?? '').trim())
const open = ref(false)
const suggestions = ref<Suggestion[]>([])
const active = ref(-1)
const shown = computed(() => open.value && suggestions.value.length > 0)
const recent = computed(() => suggestions.value[0]?.kind === 'recent')

let timer: ReturnType<typeof setTimeout> | undefined
let request: AbortController | undefined

function stop(): void {
  clearTimeout(timer)
  request?.abort()
}

/** Ctrl+K (o ⌘K) lleva al buscador desde cualquier parte de la pantalla. */
function onShortcut(event: KeyboardEvent): void {
  if (event.key.toLowerCase() !== 'k' || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
  event.preventDefault()
  const input = form.value?.querySelector('input')
  input?.focus()
  input?.select()
}
onMounted(() => window.addEventListener('keydown', onShortcut))
onBeforeUnmount(() => {
  stop()
  window.removeEventListener('keydown', onShortcut)
})

function close(): void {
  stop()
  open.value = false
  active.value = -1
}

/** Busca qué proponer. Lo anterior sigue a la vista mientras llega, y lo que se estuviera pidiendo se cancela. */
function propose(): void {
  stop()
  open.value = true
  active.value = -1
  const q = written.value
  if (!q) {
    suggestions.value = recentSearches().map((item) => ({ kind: 'recent', text: item }))
    return
  }
  if (recent.value) suggestions.value = []
  timer = setTimeout(async () => {
    const { signal } = (request = new AbortController())
    const found = await suggest(q, signal)
    if (signal.aborted) return
    suggestions.value = found
    active.value = -1
  }, TYPING_PAUSE_MS)
}

watch(
  () => value,
  (next) => {
    text.value = next
    close()
  },
)

function search(q: string): void {
  close()
  text.value = q
  if (q) rememberSearch(q)
  emit('search', q)
}

function choose({ text: chosen, to }: Suggestion): void {
  if (!to) return search(chosen)
  close()
  text.value = value
  void router.push(to)
}

function submit(): void {
  const chosen = shown.value ? suggestions.value[active.value] : undefined
  if (chosen) choose(chosen)
  else search(written.value)
}

function move(step: 1 | -1): void {
  if (!shown.value) return propose()
  // Entre la última y la primera se pasa por el campo, sin ninguna elegida
  const places = suggestions.value.length + 1
  active.value = ((active.value + 1 + step + places) % places) - 1
  document.getElementById(`${id}-${active.value}`)?.scrollIntoView({ block: 'nearest' })
}

function escape(event: KeyboardEvent): void {
  if (!shown.value) return
  event.preventDefault()
  close()
}

function leave(event: FocusEvent): void {
  if (!form.value?.contains(event.relatedTarget as Node | null)) close()
}

function forgetRecent(): void {
  forgetSearches()
  close()
  form.value?.querySelector('input')?.focus()
}
</script>

<template>
  <form ref="form" role="search" class="searcher" @submit.prevent="submit" @focusout="leave">
    <v-text-field
      v-model="text"
      variant="solo"
      rounded="pill"
      flat
      hide-details
      clearable
      type="search"
      enterkeyhint="search"
      maxlength="200"
      autocomplete="off"
      class="search"
      role="combobox"
      aria-autocomplete="list"
      aria-keyshortcuts="Control+K Meta+K"
      :aria-expanded="shown"
      :aria-controls="shown ? `${id}-list` : undefined"
      :aria-activedescendant="shown && active >= 0 ? `${id}-${active}` : undefined"
      :aria-label="$t('search.label')"
      :placeholder="$t('search.placeholder')"
      @input="propose"
      @click:control="propose"
      @click:clear="search('')"
      @keydown.down.prevent="move(1)"
      @keydown.up.prevent="move(-1)"
      @keydown.esc="escape"
    >
      <template #append-inner>
        <!-- .stop: el campo de Vuetify anula los clics que le llegan y no se enviaría el formulario -->
        <v-btn
          type="submit"
          :icon="mdiMagnify"
          color="primary"
          variant="flat"
          size="40"
          :aria-label="$t('search.submit')"
          @click.stop
        />
      </template>
    </v-text-field>

    <!-- Al pulsar en ella, el campo no pierde el foco -->
    <v-sheet v-if="shown" class="suggestions" rounded="xl" border elevation="6" @mousedown.prevent>
      <div v-if="recent" class="suggestions__header">
        <span class="text-body-small text-medium-emphasis">{{ $t('search.recent') }}</span>
        <v-btn variant="text" size="small" color="primary" @click="forgetRecent">{{ $t('search.forget') }}</v-btn>
      </div>
      <ul :id="`${id}-list`" role="listbox" :aria-label="$t('search.suggestions')">
        <li
          v-for="(item, index) in suggestions"
          :id="`${id}-${index}`"
          :key="`${item.kind} ${item.text} ${index}`"
          role="option"
          :aria-selected="index === active"
          class="suggestion"
          :class="{ 'suggestion--active': index === active }"
          @click="choose(item)"
        >
          <v-icon :icon="ICONS[item.kind]" size="20" class="text-medium-emphasis" />
          <span class="suggestion__text"><MarkedText :text="item.text" :q="recent ? '' : written" /></span>
          <span v-if="!recent" class="text-body-small text-medium-emphasis">{{ $t(`search.kinds.${item.kind}`) }}</span>
        </li>
      </ul>
    </v-sheet>
  </form>
</template>

<style scoped>
.searcher {
  position: relative;
  /* Las propuestas van por encima de las recetas */
  z-index: 3;
}
.suggestions {
  position: absolute;
  inset: calc(100% + 6px) 0 auto;
  max-height: min(420px, 60vh);
  padding-block: 8px;
  overflow-y: auto;
  text-align: start;
}
.suggestions__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-inline: 20px 8px;
}
.suggestions ul {
  padding: 0;
  list-style: none;
}
.suggestion {
  display: flex;
  gap: 14px;
  align-items: center;
  min-height: 44px;
  padding: 8px 20px;
  cursor: pointer;
}
.suggestion__text {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
.suggestion:hover {
  background: rgba(var(--v-theme-on-surface), 0.05);
}
.suggestion--active,
.suggestion--active:hover {
  background: rgba(var(--v-theme-on-surface), 0.1);
}
.search :deep(.v-field) {
  padding-inline: 12px 8px;
  border: 1px solid rgba(var(--v-border-color), 0.2);
}
.search :deep(.v-field--focused) {
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 3px rgba(var(--v-theme-accent), 0.35);
}
.search :deep(input)::placeholder {
  opacity: 0.72;
}
/* La de borrar es la de Vuetify */
.search :deep(input)::-webkit-search-cancel-button {
  display: none;
}
</style>
