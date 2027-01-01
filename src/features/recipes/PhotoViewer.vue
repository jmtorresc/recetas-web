<script setup lang="ts">
import { mdiChevronLeft, mdiChevronRight, mdiClose } from '@mdi/js'
import { computed, onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue'
import type { Photo } from '@/api/types'
import { photoAttrs } from './photos'

/** Las fotos a pantalla completa. Se pasan con el dedo, con los botones o con las flechas. */
const { photos, title } = defineProps<{ photos: Photo[]; title: string }>()
/** La que está a la vista, desde 1; null, cerrado. Va en la dirección, así que «atrás» ya lo cierra. */
const shown = defineModel<number | null>({ required: true })

const strip = useTemplateRef('strip')
const open = computed(() => shown.value !== null)
const current = computed(() => photos[(shown.value ?? 0) - 1])

const at = (element: HTMLElement) => Math.round(element.scrollLeft / (element.clientWidth || 1)) + 1

// Al abrirse, directamente en su sitio
watch(strip, (element) => element && element.scrollTo({ left: ((shown.value ?? 1) - 1) * element.clientWidth }))

function go(to: number): void {
  const element = strip.value
  if (!element || to < 1 || to > photos.length) return
  shown.value = to
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  element.scrollTo({ left: (to - 1) * element.clientWidth, behavior: still ? 'auto' : 'smooth' })
}

/** Al pasarlas con el dedo se espera a que la tira se pare: por el camino no se sabe en cuál acabará. */
let timer: ReturnType<typeof setTimeout> | undefined
function onScroll(): void {
  clearTimeout(timer)
  timer = setTimeout(() => {
    if (open.value && strip.value && at(strip.value) !== shown.value) shown.value = at(strip.value)
  }, 120)
}

/** Al girar el móvil cambia el ancho: se vuelve a la misma. */
function onResize(): void {
  strip.value?.scrollTo({ left: ((shown.value ?? 1) - 1) * strip.value.clientWidth })
}

function onKeydown(event: KeyboardEvent): void {
  if (shown.value === null || event.altKey || event.ctrlKey || event.metaKey) return
  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
  if (!by) return
  event.preventDefault()
  go(shown.value + by)
}
onMounted(() => {
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onResize)
})
</script>

<template>
  <v-dialog
    :model-value="open"
    fullscreen
    theme="dark"
    :close-on-back="false"
    transition="fade-transition"
    :aria-label="$t('photos.viewer', { title })"
    @update:model-value="shown = null"
  >
    <v-card class="viewer" color="background" rounded="0">
      <div class="viewer__header">
        <p class="text-title-medium" role="status">
          {{ $t('photos.of', { n: shown ?? 1, total: photos.length }) }}
        </p>
        <v-btn :icon="mdiClose" variant="text" :aria-label="$t('common.close')" @click="shown = null" />
      </div>
      <ul ref="strip" class="viewer__strip" tabindex="0" :aria-label="$t('photos.title')" @scroll="onScroll">
        <li v-for="(photo, index) in photos" :key="photo.id">
          <img
            v-bind="photoAttrs(photo, '100vw')"
            :alt="photo.alt ?? $t('photos.of', { n: index + 1, total: photos.length })"
            loading="lazy"
          />
        </li>
      </ul>
      <div class="viewer__footer">
        <v-btn
          v-if="photos.length > 1"
          :icon="mdiChevronLeft"
          variant="tonal"
          :aria-label="$t('photos.previous')"
          :disabled="shown === 1"
          @click="go(shown! - 1)"
        />
        <p class="text-body-large" aria-hidden="true">{{ current?.alt }}</p>
        <v-btn
          v-if="photos.length > 1"
          :icon="mdiChevronRight"
          variant="tonal"
          :aria-label="$t('photos.next')"
          :disabled="shown === photos.length"
          @click="go(shown! + 1)"
        />
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.viewer {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.viewer__header,
.viewer__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  min-height: 64px;
  padding: 8px 16px;
}
.viewer__footer p {
  flex: 1;
  text-align: center;
  overflow-wrap: anywhere;
}
.viewer__strip {
  display: flex;
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  overflow: auto hidden;
  list-style: none;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
}
.viewer__strip li {
  flex: 0 0 100%;
  scroll-snap-align: center;
  scroll-snap-stop: always;
}
.viewer__strip img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}
</style>
