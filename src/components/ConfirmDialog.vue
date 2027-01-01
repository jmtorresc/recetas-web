<script setup lang="ts">
import { useUiStore } from '@/stores/ui'

/** El único diálogo de confirmación de la web. Se abre con `ui.confirm()`. */
const ui = useUiStore()
</script>

<template>
  <v-dialog
    :model-value="ui.confirmation !== null"
    max-width="440"
    role="alertdialog"
    :aria-label="ui.confirmation?.title"
    @update:model-value="ui.resolveConfirmation(false)"
  >
    <v-card v-if="ui.confirmation" :title="ui.confirmation.title" :text="ui.confirmation.text">
      <template #actions>
        <v-spacer />
        <v-btn @click="ui.resolveConfirmation(false)">{{ $t('common.cancel') }}</v-btn>
        <v-btn
          variant="flat"
          :color="ui.confirmation.destructive ? 'error' : 'primary'"
          @click="ui.resolveConfirmation(true)"
        >
          {{ ui.confirmation.confirmLabel }}
        </v-btn>
      </template>
    </v-card>
  </v-dialog>
</template>
