<script setup lang="ts">
import { mdiArrowLeft, mdiArrowRight, mdiClose, mdiImagePlusOutline, mdiRefresh, mdiStarOutline } from '@mdi/js'
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { VueDraggable } from 'vue-draggable-plus'
import MenuButton from '@/components/MenuButton.vue'
import MenuItem from '@/components/MenuItem.vue'
import { photoAttrs } from '../photos'
import type { PhotoRow } from './form'
import RowHandle from './RowHandle.vue'
import { spliced, useRows } from './rows'
import { MAX_PHOTOS, PHOTO_TYPES, type Uploads } from './uploads'

/** Las fotos de la receta, en orden: la primera es la portada. */
const { uploads } = defineProps<{ uploads: Uploads; errorsOf: (key: string) => string[] }>()
const rows = defineModel<PhotoRow[]>({ required: true })

const { t } = useI18n()
const root = useTemplateRef('root')
const picker = useTemplateRef('picker')
const { announcement, remove, move } = useRows(rows, root)

const nameOf = (index: number) => t('photos.name', { n: index + 1 })
const uploadOf = (row: PhotoRow) => uploads.uploads.get(row.key)

/** Las que no se han podido añadir. Se quedan a la vista: elegir otras lleva su tiempo. */
const problems = ref<string[]>([])

function add(files: Iterable<File>): void {
  problems.value = uploads.add(files).map((problem) => t(`photos.${problem.reason}`, { n: MAX_PHOTOS, ...problem }))
}

function onPicked(event: Event): void {
  const input = event.target as HTMLInputElement
  add([...(input.files ?? [])])
  // Para poder elegir otra vez la misma
  input.value = ''
}

function take(row: PhotoRow, index: number): void {
  uploads.forget(row.key)
  remove(index)
}

function makeCover(row: PhotoRow, index: number): void {
  rows.value = [row, ...spliced(rows.value, index, 1)]
  announcement.value = t('photos.isCover')
}

// --- Soltar ficheros ---

/** Valen en toda la página: sin esto, el navegador abriría la foto y se perdería lo escrito. */
const dropping = ref(false)
const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

function onDragOver(event: DragEvent): void {
  if (!hasFiles(event)) return
  event.preventDefault()
  dropping.value = true
}
function onDragLeave(event: DragEvent): void {
  // Sin otro elemento al que pasar: ha salido de la ventana
  if (!event.relatedTarget) dropping.value = false
}
function onDrop(event: DragEvent): void {
  dropping.value = false
  if (!hasFiles(event)) return
  event.preventDefault()
  add([...event.dataTransfer!.files])
}
onMounted(() => {
  window.addEventListener('dragover', onDragOver)
  window.addEventListener('dragleave', onDragLeave)
  window.addEventListener('drop', onDrop)
})
onBeforeUnmount(() => {
  window.removeEventListener('dragover', onDragOver)
  window.removeEventListener('dragleave', onDragLeave)
  window.removeEventListener('drop', onDrop)
})
</script>

<template>
  <div ref="root">
    <VueDraggable
      v-show="rows.length"
      v-model="rows"
      tag="ul"
      class="photos"
      handle=".row-handle"
      ghost-class="photos__ghost"
      :animation="150"
      :force-fallback="true"
      :scroll-sensitivity="80"
    >
      <li v-for="(row, index) in rows" :key="row.key" :data-key="row.key">
        <div class="photos__image">
          <img v-if="row.image" v-bind="photoAttrs(row.image, '240px')" alt="" draggable="false" />
          <img v-else :src="uploadOf(row)?.preview" alt="" draggable="false" />
          <span v-if="index === 0" class="photos__tag photos__cover text-label-medium">{{ $t('photos.cover') }}</span>
          <RowHandle
            class="photos__tag photos__handle"
            :name="nameOf(index)"
            @move="move(index, $event)"
            @keydown.left.prevent="move(index, -1)"
            @keydown.right.prevent="move(index, 1)"
          />
          <MenuButton
            class="photos__menu"
            variant="flat"
            color="surface"
            size="40"
            :label="$t('editor.options', { name: nameOf(index) })"
          >
            <MenuItem
              :icon="mdiStarOutline"
              :title="$t('photos.makeCover')"
              :disabled="index === 0"
              @click="makeCover(row, index)"
            />
            <MenuItem
              :icon="mdiArrowLeft"
              :title="$t('photos.before')"
              :disabled="index === 0"
              @click="move(index, -1)"
            />
            <MenuItem
              :icon="mdiArrowRight"
              :title="$t('photos.after')"
              :disabled="index === rows.length - 1"
              @click="move(index, 1)"
            />
            <MenuItem :icon="mdiClose" :title="$t('editor.remove')" @click="take(row, index)" />
          </MenuButton>
          <div v-if="uploadOf(row)?.error" class="photos__state">
            <p class="text-body-small" role="alert">{{ uploadOf(row)!.error }}</p>
            <v-btn size="small" variant="tonal" :prepend-icon="mdiRefresh" @click="uploads.retry(row.key)">
              {{ $t('common.retry') }}
            </v-btn>
          </div>
          <!-- Cuando ha llegado entera, la API todavía la está preparando -->
          <v-progress-linear
            v-else-if="uploadOf(row)"
            absolute
            location="bottom"
            color="primary"
            bg-color="surface"
            bg-opacity="0.8"
            height="8"
            :model-value="uploadOf(row)!.progress * 100"
            :indeterminate="uploadOf(row)!.progress === 1"
            :aria-label="$t('photos.uploading', { name: nameOf(index) })"
          />
        </div>
        <v-text-field
          v-model="row.alt"
          variant="underlined"
          density="compact"
          maxlength="200"
          hide-details="auto"
          :aria-label="$t('photos.alt', { name: nameOf(index) })"
          :placeholder="$t('photos.altPlaceholder')"
          :error-messages="errorsOf(row.key)"
        />
      </li>
    </VueDraggable>
    <p class="d-sr-only" role="status">{{ announcement }}</p>

    <v-alert
      v-if="problems.length"
      type="error"
      variant="tonal"
      class="mb-4"
      closable
      :close-label="$t('common.close')"
      @click:close="problems = []"
    >
      <p v-for="problem in problems" :key="problem">{{ problem }}</p>
    </v-alert>

    <div class="photos__add" :class="{ 'photos__add--empty': !rows.length }">
      <v-btn variant="tonal" color="primary" :prepend-icon="mdiImagePlusOutline" @click="picker?.click()">
        {{ $t('photos.add') }}
      </v-btn>
      <p class="text-body-medium text-medium-emphasis">
        <span class="photos__drag">{{ $t('photos.dragHint') }}</span>
        {{ $t('photos.coverHint') }}
      </p>
      <input ref="picker" type="file" multiple hidden :accept="PHOTO_TYPES.join()" @change="onPicked" />
    </div>

    <div v-if="dropping" class="photos__drop text-headline-small">
      <v-icon :icon="mdiImagePlusOutline" size="56" />
      {{ $t('photos.drop') }}
    </div>
  </div>
</template>

<style scoped>
.photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: 16px;
  margin: 0 0 20px;
  padding: 0;
  list-style: none;
}
.photos__image {
  position: relative;
  aspect-ratio: 4 / 3;
  overflow: hidden;
  border-radius: 18px;
  background: rgb(var(--v-theme-surface-variant));
}
.photos__image img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.photos__tag {
  position: absolute;
  border-radius: 999px;
  color: rgb(var(--v-theme-on-surface));
  background: rgb(var(--v-theme-surface));
}
.photos__cover {
  bottom: 10px;
  inset-inline-start: 10px;
  padding: 4px 12px;
}
.photos__handle {
  top: 8px;
  width: 40px;
  inset-inline-start: 8px;
}
.photos__menu {
  position: absolute;
  top: 8px;
  inset-inline-end: 8px;
}
.photos__ghost {
  opacity: 0.35;
}
.photos__state {
  position: absolute;
  bottom: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 10px 12px;
  color: rgb(var(--v-theme-error));
  background: rgb(var(--v-theme-surface));
}
/* Hace de etiqueta: tiene que leerse bien */
.photos :deep(input::placeholder) {
  opacity: var(--v-medium-emphasis-opacity);
}
.photos__add {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 16px;
}
.photos__add--empty {
  padding: 20px;
  border: 2px dashed rgb(var(--v-theme-accent));
  border-radius: 20px;
}
/* Con el dedo no hay nada que arrastrar desde fuera */
@media not (hover: hover) {
  .photos__drag {
    display: none;
  }
}
.photos__drop {
  position: fixed;
  z-index: 2500;
  inset: 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  border: 3px dashed rgb(var(--v-theme-primary));
  border-radius: 28px;
  color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-background), 0.94);
  pointer-events: none;
}
@media (max-width: 599px) {
  .photos {
    grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
    gap: 12px;
  }
}
</style>
