<script setup lang="ts">
/** Una acción de `MenuButton`. */
defineProps<{ icon: string; title: string; disabled?: boolean }>()
</script>

<template>
  <v-list-item
    role="menuitem"
    :prepend-icon="icon"
    :title="title"
    :disabled="disabled"
    :aria-disabled="disabled || undefined"
  />
</template>
