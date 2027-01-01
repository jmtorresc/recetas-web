<script setup lang="ts">
import { computed, ref } from 'vue'
import EntryDialog from '@/features/organize/EntryDialog.vue'
import { useSourceTypeName } from '@/features/organize/sources'
import { useCatalogStore } from '@/stores/catalog'
import CatalogField from './CatalogField.vue'

defineOptions({ inheritAttrs: false })
/** De dónde viene la receta: una persona, un libro, una web… Las que faltan se añaden aquí mismo. */
const model = defineModel<string | null>({ required: true })
const catalog = useCatalogStore()
const typeName = useSourceTypeName()

const items = computed(
  () => catalog.sources.data?.map(({ id, name, type }) => ({ id, name, hint: typeName(type) })) ?? [],
)
const open = ref(false)
const written = ref('')
/** Si se ha pegado una dirección, es una web, y se llama como su dominio. */
const start = computed(() =>
  /^https?:\/\//i.test(written.value)
    ? { type: 'web' as const, name: hostOf(written.value), url: written.value }
    : { name: written.value },
)

function add(name: string): void {
  written.value = name
  open.value = true
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}
</script>

<template>
  <CatalogField v-model="model" v-bind="$attrs" :items="items" :label="$t('editor.source')" addable @add="add" />
  <EntryDialog v-model="open" kind="sources" :start="start" @saved="model = $event.id" />
</template>
