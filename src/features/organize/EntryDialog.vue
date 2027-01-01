<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import type { SourceType } from '@/api/types'
import { useReadOnly } from '@/lib/readOnly'
import { useFormErrors } from '@/lib/useFormErrors'
import IconField from './IconField.vue'
import { SOURCE_TYPES, useSourceTypeName } from './sources'
import { useOrganizeStore, type Entry, type Kind } from './store'

/** Añadir una categoría, una etiqueta o una fuente, o cambiar la que venga en `entry`. */
const {
  kind,
  entry = null,
  start = {},
} = defineProps<{
  kind: Kind
  entry?: Entry | null
  /** Lo que ya se sabe de una nueva. */
  start?: Partial<Draft>
}>()
const emit = defineEmits<{ saved: [entry: Entry] }>()
const open = defineModel<boolean>({ required: true })

interface Draft {
  name: string
  icon: string | null
  type: SourceType
  url: string
}
/** Lo que cabe en un nombre (docs/modelo-datos.md). */
const LONGEST: Record<Kind, number> = { categories: 60, tags: 40, sources: 120 }

const organize = useOrganizeStore()
const readOnly = useReadOnly()
const typeName = useSourceTypeName()
const { saving, errorsOf, clear, submit } = useFormErrors()
const draft = reactive<Draft>({ name: '', icon: null, type: 'person', url: '' })

watch(
  open,
  (now) => {
    if (!now) return
    clear()
    const { name, icon, type, url } = {
      ...start,
      ...(entry as (Partial<Omit<Draft, 'url'>> & { url?: string | null }) | null),
    }
    Object.assign(draft, { name: name ?? '', icon: icon ?? null, type: type ?? 'person', url: url ?? '' })
  },
  { immediate: true },
)

const title = computed(() => `organize.${entry ? 'edit' : 'new'}.${kind}`)
const body = computed(() => {
  const name = draft.name.trim()
  if (kind === 'categories') return { name, icon: draft.icon }
  if (kind === 'tags') return { name }
  return { name, type: draft.type, url: draft.type === 'person' ? null : draft.url.trim() || null }
})

async function save(): Promise<void> {
  if (!body.value.name || readOnly.value) return
  const done = await submit(async () => {
    const saved = await (entry ? organize.change(kind, entry.id, body.value) : organize.add(kind, body.value))
    emit('saved', saved)
  })
  if (done) open.value = false
}
</script>

<template>
  <v-dialog v-model="open" max-width="460" scrollable :aria-label="$t(title)">
    <v-card :title="$t(title)">
      <v-card-text class="d-flex flex-column ga-4 pt-2">
        <v-btn-toggle
          v-if="kind === 'sources'"
          v-model="draft.type"
          mandatory
          divided
          variant="outlined"
          color="primary"
          class="w-100 flex-shrink-0"
          :aria-label="$t('organize.type')"
        >
          <v-btn
            v-for="type in SOURCE_TYPES"
            :key="type"
            :value="type"
            class="flex-grow-1 px-2"
            :text="typeName(type)"
          />
        </v-btn-toggle>
        <v-text-field
          v-model="draft.name"
          autofocus
          class="flex-grow-0"
          :label="$t('organize.name')"
          :maxlength="LONGEST[kind]"
          hide-details="auto"
          :error-messages="errorsOf('name')"
          @keydown.enter="save"
        />
        <v-text-field
          v-if="kind === 'sources' && draft.type !== 'person'"
          v-model="draft.url"
          type="url"
          class="flex-grow-0"
          :label="$t('organize.url')"
          placeholder="https://"
          hide-details="auto"
          :error-messages="errorsOf('url')"
          @keydown.enter="save"
        />
        <IconField v-if="kind === 'categories'" v-model="draft.icon" />
      </v-card-text>
      <template #actions>
        <v-spacer />
        <v-btn @click="open = false">{{ $t('common.cancel') }}</v-btn>
        <v-btn
          variant="flat"
          color="primary"
          :loading="saving"
          :disabled="!draft.name.trim() || readOnly"
          @click="save"
        >
          {{ $t(entry ? 'organize.save' : 'organize.addShort') }}
        </v-btn>
      </template>
    </v-card>
  </v-dialog>
</template>
