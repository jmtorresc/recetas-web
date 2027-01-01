<script setup lang="ts">
import { mdiArrowDown, mdiArrowUp, mdiClose } from '@mdi/js'
import MenuButton from '@/components/MenuButton.vue'
import MenuItem from '@/components/MenuItem.vue'

/** Lo que se puede hacer con una fila, también sin arrastrar. */
defineProps<{ name: string; first: boolean; last: boolean }>()
defineEmits<{ move: [by: -1 | 1]; remove: [] }>()
</script>

<template>
  <MenuButton variant="text" size="40" :label="$t('editor.options', { name })">
    <slot />
    <MenuItem :icon="mdiArrowUp" :title="$t('editor.up')" :disabled="first" @click="$emit('move', -1)" />
    <MenuItem :icon="mdiArrowDown" :title="$t('editor.down')" :disabled="last" @click="$emit('move', 1)" />
    <MenuItem :icon="mdiClose" :title="$t('editor.remove')" @click="$emit('remove')" />
  </MenuButton>
</template>
