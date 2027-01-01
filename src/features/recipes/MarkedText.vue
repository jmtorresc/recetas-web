<script setup lang="ts">
import { computed } from 'vue'
import { highlight } from './search'

/** Un texto con lo que se busca resaltado. */
const { text, q } = defineProps<{ text: string; q: string }>()
const pieces = computed(() => (q ? highlight(text, q) : [{ text, found: false }]))
</script>

<template>
  <!-- prettier-ignore -->
  <template v-for="(piece, index) in pieces" :key="index"><mark v-if="piece.found">{{ piece.text }}</mark><template v-else>{{ piece.text }}</template></template>
</template>

<style scoped>
mark {
  color: inherit;
  background: rgba(var(--v-theme-accent), 0.3);
  border-radius: 3px;
}
</style>
