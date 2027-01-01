<script setup lang="ts">
import { useAuthStore } from '@/features/auth/store'

/** La sesión ha caducado con la página abierta: se puede volver a entrar sin perder dónde se estaba. */
const auth = useAuthStore()
</script>

<template>
  <v-dialog
    :model-value="auth.status === 'expired'"
    persistent
    max-width="420"
    :aria-label="$t('session.expiredTitle')"
  >
    <v-card :title="$t('session.expiredTitle')" :text="$t('session.expiredText')">
      <template #actions>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="auth.login()">{{ $t('welcome.login') }}</v-btn>
      </template>
    </v-card>
  </v-dialog>
</template>
