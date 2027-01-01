<script setup lang="ts">
import { mdiPlus } from '@mdi/js'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fold, matches } from '@/lib/text'

/**
 * Elegir una entrada de un catálogo escribiendo parte de su nombre. Con `addable`, lo que no está se
 * puede añadir desde la propia lista.
 */
interface Entry {
  id: string
  name: string
  hint?: string
}
const { items, addable = false } = defineProps<{ items: Entry[]; addable?: boolean }>()
const emit = defineEmits<{ add: [name: string] }>()
const model = defineModel<string | null>({ required: true })

const ADD = 'add'
const { t } = useI18n()
const search = ref('')

const options = computed<Entry[]>(() => {
  const written = search.value.trim()
  const known = !written || items.some((item) => fold(item.name) === fold(written))
  return addable && !known ? [...items, { id: ADD, name: t('editor.addToCatalog', { name: written }) }] : items
})

function choose(id: string | null): void {
  if (id === ADD) emit('add', search.value.trim())
  else model.value = id
}
</script>

<template>
  <v-autocomplete
    v-model:search="search"
    :model-value="model"
    :items="options"
    item-title="name"
    item-value="id"
    variant="outlined"
    density="comfortable"
    clearable
    menu-icon=""
    :custom-filter="(name, query, item) => item?.value === ADD || matches(name, query)"
    :no-data-text="$t('editor.noneFound')"
    @update:model-value="choose"
  >
    <template #item="{ item, props }">
      <v-list-item v-bind="props" :subtitle="item.hint" :prepend-icon="item.id === ADD ? mdiPlus : undefined" />
    </template>
  </v-autocomplete>
</template>
