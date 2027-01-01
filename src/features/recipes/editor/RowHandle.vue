<script setup lang="ts">
import { mdiDragVertical } from '@mdi/js'

/** Para mover una fila: arrastrándola o, con el teclado, con las flechas. */
defineProps<{ name: string }>()
defineEmits<{ move: [by: -1 | 1] }>()
</script>

<template>
  <button
    type="button"
    class="row-handle"
    :aria-label="$t('editor.move', { name })"
    @keydown.up.prevent="$emit('move', -1)"
    @keydown.down.prevent="$emit('move', 1)"
  >
    <v-icon :icon="mdiDragVertical" size="22" />
  </button>
</template>

<style scoped>
.row-handle {
  flex: none;
  width: 32px;
  height: 40px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  background: none;
  cursor: grab;
  /* Al arrastrarla con el dedo, la página no se desplaza */
  touch-action: none;
}
.row-handle:active {
  cursor: grabbing;
}
</style>
