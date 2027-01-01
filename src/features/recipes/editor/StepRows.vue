<script setup lang="ts">
import { mdiPlus } from '@mdi/js'
import { useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { VueDraggable } from 'vue-draggable-plus'
import { newStep, splitSteps, type StepRow } from './form'
import RowHandle from './RowHandle.vue'
import RowMenu from './RowMenu.vue'
import { isEnter, spliced, useRows } from './rows'

/** Los pasos de la preparación, en orden. Con Intro se pasa al siguiente. */
defineProps<{ errorsOf: (key: string) => string[] }>()
const rows = defineModel<StepRow[]>({ required: true })

const { t } = useI18n()
const root = useTemplateRef('root')
const { announcement, focus, insert, remove, move } = useRows(rows, root)

const nameOf = (index: number) => t('editor.step', { n: index + 1 })

function onKey(event: KeyboardEvent, row: StepRow, index: number): void {
  if (isEnter(event)) {
    event.preventDefault()
    insert(index + 1, newStep())
  } else if (event.key === 'Backspace' && rows.value.length > 1 && !row.text) {
    event.preventDefault()
    remove(index)
  }
}

/** Una preparación entera pegada en un paso en blanco se reparte: un paso por línea. */
function onPaste(event: ClipboardEvent, row: StepRow, index: number): void {
  const steps = splitSteps(event.clipboardData?.getData('text/plain') ?? '')
  if (row.text.trim() || steps.length < 2) return
  event.preventDefault()
  const added = steps.map((text) => newStep({ text }))
  rows.value = spliced(rows.value, index, 1, ...added)
  void focus(added.at(-1)?.key)
}
</script>

<template>
  <div ref="root">
    <VueDraggable
      v-model="rows"
      tag="ol"
      class="rows"
      handle=".row-handle"
      ghost-class="rows__ghost"
      :animation="150"
      :force-fallback="true"
      :scroll-sensitivity="80"
    >
      <li v-for="(row, index) in rows" :key="row.key" :data-key="row.key">
        <RowHandle :name="nameOf(index)" @move="move(index, $event)" />
        <span class="rows__number text-body-medium" aria-hidden="true">{{ index + 1 }}</span>
        <v-textarea
          v-model="row.text"
          class="rows__line"
          variant="underlined"
          density="compact"
          rows="1"
          auto-grow
          hide-details="auto"
          maxlength="4000"
          :aria-label="nameOf(index)"
          :placeholder="index === 0 ? $t('editor.stepPlaceholder') : undefined"
          :error-messages="errorsOf(row.key)"
          @keydown="onKey($event, row, index)"
          @paste="onPaste($event, row, index)"
        />
        <RowMenu
          :name="nameOf(index)"
          :first="index === 0"
          :last="index === rows.length - 1"
          @move="move(index, $event)"
          @remove="remove(index)"
        />
      </li>
    </VueDraggable>
    <p class="d-sr-only" role="status">{{ announcement }}</p>
    <v-btn variant="tonal" color="primary" class="mt-4" :prepend-icon="mdiPlus" @click="insert(rows.length, newStep())">
      {{ $t('editor.addStep') }}
    </v-btn>
  </div>
</template>

<style src="./rows.css" scoped></style>
