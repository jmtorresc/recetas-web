<script setup lang="ts">
import { mdiCloudCheckOutline, mdiCloudOffOutline, mdiUpdate } from '@mdi/js'
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useAuthStore } from '@/features/auth/store'
import { newVersion } from '@/lib/newVersion'
import { useConnectionStore } from '@/stores/connection'

/** Lo que hay que saber de la conexión y de la versión, encima de la página. De uno en uno. */
const auth = useAuthStore()
const connection = useConnectionStore()
const route = useRoute()

/** Con la pantalla ocupada en una sola cosa, lo que puede esperar no la interrumpe. */
const busy = computed(() => route.meta.editor === true || !!route.query.paso || !!route.query.foto)
const postponed = ref(false)

const reconnecting = ref(false)
async function reconnect(): Promise<void> {
  reconnecting.value = true
  await auth.reconnect(route.fullPath)
}

const reload = () => window.location.reload()

// La web se abrió sin conexión y ya la hay. Recuperar la sesión vuelve a cargar la página: leyendo una receta
// se ofrece, y en lo demás se hace
watch(
  () => auth.status === 'offline' && !connection.offline,
  (back) => back && route.name !== 'recipe' && void reconnect(),
)
</script>

<template>
  <v-alert
    v-if="connection.offline"
    type="warning"
    variant="tonal"
    density="compact"
    rounded="0"
    role="status"
    :icon="mdiCloudOffOutline"
    :text="$t('errors.offlineBanner')"
  />
  <v-alert
    v-else-if="auth.status === 'offline' && !busy"
    type="info"
    variant="tonal"
    density="compact"
    rounded="0"
    role="status"
    :icon="mdiCloudCheckOutline"
    :text="$t('errors.onlineAgain')"
  >
    <template #append>
      <v-btn variant="text" size="small" :loading="reconnecting" @click="reconnect">{{ $t('errors.connect') }}</v-btn>
    </template>
  </v-alert>
  <v-alert
    v-else-if="newVersion && !postponed && !busy"
    type="info"
    variant="tonal"
    density="compact"
    rounded="0"
    role="status"
    :icon="mdiUpdate"
    :text="$t('app.newVersion')"
  >
    <template #append>
      <v-btn variant="text" size="small" @click="postponed = true">{{ $t('app.later') }}</v-btn>
      <v-btn variant="text" size="small" @click="reload">{{ $t('app.update') }}</v-btn>
    </template>
  </v-alert>
</template>
