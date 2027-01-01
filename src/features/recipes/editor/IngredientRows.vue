<script setup lang="ts">
import { mdiClipboardTextOutline, mdiFormatListGroup, mdiPencilOutline, mdiPlus, mdiScaleBalance } from '@mdi/js'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { VueDraggable } from 'vue-draggable-plus'
import MenuItem from '@/components/MenuItem.vue'
import { useErrorText } from '@/lib/errorText'
import { useCatalogStore } from '@/stores/catalog'
import { useUiStore } from '@/stores/ui'
import { formatQuantity, readQuantity } from '../scale'
import CatalogField from './CatalogField.vue'
import { newGroup, newLine, toRows, type IngredientRow, type LineRow } from './form'
import { readLine, readList } from './reading'
import RowHandle from './RowHandle.vue'
import RowMenu from './RowMenu.vue'
import { isEnter, spliced, useRows } from './rows'

/**
 * Los ingredientes se escriben como en un papel, uno por línea. La API entiende la cantidad, la unidad
 * y el ingrediente, que se ven debajo y se pueden corregir.
 */
defineProps<{ errorsOf: (key: string) => string[] }>()
const emit = defineEmits<{ found: [servings: number | null, notes: string[]] }>()
const rows = defineModel<IngredientRow[]>({ required: true })

const { t, locale } = useI18n()
const ui = useUiStore()
const errorText = useErrorText()
const catalog = useCatalogStore()
const root = useTemplateRef('root')
const { announcement, focus, insert, remove, move } = useRows(rows, root)

const units = computed(() => new Map(catalog.units.data?.map((unit) => [unit.id, unit])))
const ingredients = computed(() => new Map(catalog.ingredients.data?.map((item) => [item.id, item.name])))
const unitItems = computed(
  () => catalog.units.data?.map(({ id, name, symbol }) => ({ id, name, hint: symbol ?? undefined })) ?? [],
)

/** La fila con la cantidad, la unidad y el ingrediente a la vista. */
const details = ref<string | null>(null)

const nameOf = (row: IngredientRow, index: number) =>
  (row.kind === 'group' ? row.name : row.text).trim() || t('editor.lineNumber', { n: index + 1 })

/** Lo que se ha entendido de una línea: «200 g · Harina». */
function summary({ quantity, unit_id, ingredient_id }: LineRow): string {
  const unit = units.value.get(unit_id ?? '')
  const amount = quantity === null ? '' : formatQuantity(quantity, locale.value, unit)
  const measure = unit && (unit.symbol ?? (quantity !== null && quantity > 1 ? unit.plural : null) ?? unit.name)
  return [[amount, measure].filter(Boolean).join(' '), ingredients.value.get(ingredient_id ?? '')]
    .filter(Boolean)
    .join(' · ')
}

/** Al terminar una línea: «Para la masa:» es un grupo, y lo demás se intenta entender. */
function finish(row: IngredientRow): void {
  if (row.kind === 'group') return
  const index = rows.value.indexOf(row)
  const heading = /^\s*(\S.*?)\s*:\s*$/.exec(row.text)?.[1]
  if (heading && index >= 0) rows.value = spliced(rows.value, index, 1, { ...newGroup(heading), key: row.key })
  else void readLine(row)
}

function onKey(event: KeyboardEvent, row: IngredientRow, index: number): void {
  if (isEnter(event)) {
    event.preventDefault()
    finish(row)
    insert(index + 1, newLine())
  } else if (event.key === 'Backspace' && rows.value.length > 1 && !(row.kind === 'group' ? row.name : row.text)) {
    event.preventDefault()
    remove(index)
  }
}

/** Al pegar varias líneas en una, cada una va a la suya. */
function onPaste(event: ClipboardEvent, row: LineRow, index: number): void {
  const text = event.clipboardData?.getData('text/plain') ?? ''
  if (!/\S\s*[\r\n]+\s*\S/.test(text)) return
  event.preventDefault()
  void addList(text, row.text.trim() ? index + 1 : index)
}

const pasting = ref(false)
const pasted = ref('')
const reading = ref(false)

async function addList(text: string, index = rows.value.length): Promise<boolean> {
  reading.value = true
  try {
    const list = await readList(text)
    const added = toRows(list.ingredients)
    // Se quita la línea en blanco en la que se ha pegado, o la última
    const at = isBlank(rows.value[index]) ? index : isBlank(rows.value[index - 1]) ? index - 1 : index
    rows.value = spliced(rows.value, at, isBlank(rows.value[at]) ? 1 : 0, ...added)
    emit('found', list.servings, list.notes)
    void focus(added.at(-1)?.key)
    return true
  } catch (error) {
    ui.notify(errorText(error), 'error')
    return false
  } finally {
    reading.value = false
  }
}

const isBlank = (row: IngredientRow | undefined) => row?.kind === 'line' && !row.text.trim()

async function addPasted(): Promise<void> {
  if (await addList(pasted.value)) {
    pasting.value = false
    pasted.value = ''
  }
}

const quantityText = (quantity: number | null) =>
  quantity === null
    ? ''
    : new Intl.NumberFormat(locale.value, { maximumFractionDigits: 3, useGrouping: false }).format(quantity)

async function addIngredient(row: LineRow, name: string): Promise<void> {
  try {
    row.ingredient_id = (await catalog.addIngredient(name[0]!.toUpperCase() + name.slice(1))).id
  } catch (error) {
    ui.notify(errorText(error), 'error')
  }
}
</script>

<template>
  <div ref="root">
    <VueDraggable
      v-model="rows"
      tag="ul"
      class="rows"
      handle=".row-handle"
      ghost-class="rows__ghost"
      :animation="150"
      :force-fallback="true"
      :scroll-sensitivity="80"
    >
      <li v-for="(row, index) in rows" :key="row.key" :data-key="row.key">
        <RowHandle :name="nameOf(row, index)" @move="move(index, $event)" />
        <v-text-field
          v-if="row.kind === 'group'"
          v-model="row.name"
          class="rows__group"
          variant="underlined"
          density="compact"
          hide-details
          maxlength="80"
          :aria-label="$t('editor.group')"
          :placeholder="$t('editor.groupPlaceholder')"
          @keydown="onKey($event, row, index)"
        />
        <div v-else class="rows__line">
          <v-textarea
            v-model="row.text"
            variant="underlined"
            density="compact"
            rows="1"
            auto-grow
            hide-details="auto"
            maxlength="300"
            :aria-label="$t('editor.line', { n: index + 1 })"
            :placeholder="index === 0 ? $t('editor.linePlaceholder') : undefined"
            :error-messages="errorsOf(row.key)"
            @keydown="onKey($event, row, index)"
            @paste="onPaste($event, row, index)"
            @update:focused="$event || finish(row)"
          />
          <button
            v-if="details !== row.key && summary(row)"
            type="button"
            class="rows__read text-body-small"
            :aria-label="$t('editor.fixLine', { read: summary(row) })"
            @click="details = row.key"
          >
            {{ summary(row) }} <v-icon :icon="mdiPencilOutline" size="14" />
          </button>
          <div
            v-if="details === row.key"
            class="rows__details"
            role="group"
            :aria-label="$t('editor.details', { name: nameOf(row, index) })"
          >
            <p class="text-body-small text-medium-emphasis">{{ $t('editor.detailsHint') }}</p>
            <v-text-field
              :model-value="quantityText(row.quantity)"
              :label="$t('editor.quantity')"
              variant="outlined"
              density="comfortable"
              hide-details
              inputmode="decimal"
              maxlength="10"
              @change="row.quantity = readQuantity(($event.target as HTMLInputElement).value)"
            />
            <CatalogField v-model="row.unit_id" :items="unitItems" :label="$t('editor.unit')" hide-details />
            <CatalogField
              v-model="row.ingredient_id"
              class="rows__ingredient"
              :items="catalog.ingredients.data ?? []"
              :label="$t('editor.ingredient')"
              hide-details
              addable
              @add="addIngredient(row, $event)"
            />
            <v-btn variant="text" color="primary" class="rows__done" @click="details = null">
              {{ $t('editor.done') }}
            </v-btn>
          </div>
        </div>
        <RowMenu
          :name="nameOf(row, index)"
          :first="index === 0"
          :last="index === rows.length - 1"
          @move="move(index, $event)"
          @remove="remove(index)"
        >
          <MenuItem
            v-if="row.kind === 'line'"
            :icon="mdiScaleBalance"
            :title="$t('editor.openDetails')"
            @click="details = row.key"
          />
        </RowMenu>
      </li>
    </VueDraggable>
    <p class="d-sr-only" role="status">{{ announcement }}</p>

    <div class="d-flex flex-wrap ga-2 mt-4">
      <v-btn variant="tonal" color="primary" :prepend-icon="mdiPlus" @click="insert(rows.length, newLine())">
        {{ $t('editor.addLine') }}
      </v-btn>
      <v-btn variant="text" color="primary" :prepend-icon="mdiFormatListGroup" @click="insert(rows.length, newGroup())">
        {{ $t('editor.addGroup') }}
      </v-btn>
      <v-btn
        variant="text"
        color="primary"
        :prepend-icon="mdiClipboardTextOutline"
        :loading="reading"
        @click="pasting = true"
      >
        {{ $t('editor.pasteList') }}
      </v-btn>
    </div>

    <v-dialog v-model="pasting" max-width="560" :aria-label="$t('editor.pasteList')">
      <v-card :title="$t('editor.pasteList')">
        <v-card-text>
          <p class="mb-4">{{ $t('editor.pasteHint') }}</p>
          <v-textarea
            v-model="pasted"
            variant="outlined"
            rows="8"
            max-rows="16"
            auto-grow
            autofocus
            hide-details
            maxlength="30000"
            :aria-label="$t('editor.pasteLabel')"
            :placeholder="$t('editor.pastePlaceholder')"
          />
        </v-card-text>
        <template #actions>
          <v-spacer />
          <v-btn @click="pasting = false">{{ $t('common.cancel') }}</v-btn>
          <v-btn variant="flat" color="primary" :loading="reading" :disabled="!pasted.trim()" @click="addPasted">
            {{ $t('editor.add') }}
          </v-btn>
        </template>
      </v-card>
    </v-dialog>
  </div>
</template>

<style src="./rows.css" scoped></style>
