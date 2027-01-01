<script setup lang="ts">
import { mdiAlertCircleOutline, mdiCloudOffOutline } from '@mdi/js'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ApiError } from '@/api/error'
import { useErrorText } from '@/lib/errorText'

/**
 * Una petición que ha fallado y no deja nada que enseñar, con la forma de volver a intentarlo. `offlineText` es
 * lo que se dice si lo que falta es la conexión. Con `page` es la pantalla entera, y su título el principal.
 */
const { error } = defineProps<{ error: ApiError; offlineText?: string; page?: boolean }>()
defineEmits<{ retry: [] }>()
const errorText = useErrorText()
const { t } = useI18n()
const title = computed(() => t(error.offline ? 'errors.offlineTitle' : 'errors.genericTitle'))
</script>

<template>
  <v-empty-state
    role="alert"
    :icon="error.offline ? mdiCloudOffOutline : mdiAlertCircleOutline"
    :title="title"
    :text="(error.offline && offlineText) || errorText(error)"
    :action-text="$t('common.retry')"
    @click:action="$emit('retry')"
  >
    <template v-if="page" #title>
      <h1 class="text-headline-small font-weight-bold mb-2">{{ title }}</h1>
    </template>
  </v-empty-state>
</template>
