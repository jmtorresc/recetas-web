<script setup lang="ts">
import { mdiDotsVertical } from '@mdi/js'

/** Botón ⋮ con un menú de acciones (`MenuItem`). Se abre dentro del contenido para no salir de su zona. */
defineProps<{ label: string }>()
</script>

<template>
  <v-btn icon :aria-label="label">
    <v-icon :icon="mdiDotsVertical" />
    <v-menu activator="parent" attach="#contenido">
      <v-list role="menu" :aria-label="label">
        <slot />
      </v-list>
    </v-menu>
  </v-btn>
</template>
