<script setup lang="ts">
import { mdiClose } from '@mdi/js'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import { useUiStore, type Toast } from '@/stores/ui'

const ui = useUiStore()

/** Vuetify solo conoce sus propios campos del aviso. */
const actionOf = (item: unknown) => (item as Toast).action

function act(item: unknown, close: () => void): void {
  close()
  actionOf(item)?.run()
}
</script>

<template>
  <v-app>
    <router-view />
    <ConfirmDialog />
    <v-snackbar-queue v-model="ui.toasts" :timeout="5000" location="bottom">
      <template #actions="{ item, props }">
        <v-btn v-if="actionOf(item)" variant="text" @click="act(item, props.onClick)">
          {{ actionOf(item)!.label }}
        </v-btn>
        <v-btn icon variant="text" size="small" color="inherit" :aria-label="$t('common.close')" @click="props.onClick">
          <v-icon :icon="mdiClose" />
        </v-btn>
      </template>
    </v-snackbar-queue>
  </v-app>
</template>
