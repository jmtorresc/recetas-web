<script setup lang="ts">
import { mdiCompassOffOutline } from '@mdi/js'
</script>

<template>
  <v-empty-state
    :icon="mdiCompassOffOutline"
    :text="$t('errors.notFound')"
    :action-text="$t('common.back')"
    to="/"
    class="fill-height"
  >
    <template #title>
      <h1 class="text-headline-small font-weight-bold mb-2">{{ $t('errors.notFoundTitle') }}</h1>
    </template>
  </v-empty-state>
</template>
