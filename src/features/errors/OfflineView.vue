<script setup lang="ts">
import { mdiCloudOffOutline } from '@mdi/js'
import { ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/features/auth/store'
import { returnPath } from '@/lib/returnPath'
import { useConnectionStore } from '@/stores/connection'

/**
 * La web se ha abierto sin conexión y no hay nada guardado que enseñar, o se ha pedido algo que la necesita. En
 * cuanto se llega al servidor, se sigue.
 */
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const connection = useConnectionStore()
const checking = ref(false)

async function retry(): Promise<void> {
  checking.value = true
  await connection.check()
  checking.value = false
}

function proceed(): void {
  const wanted = returnPath(route.query)
  void (auth.isAuthenticated ? router.replace(wanted) : auth.reconnect(wanted))
}
watch(
  () => connection.offline,
  (offline) => !offline && proceed(),
  { immediate: true },
)
</script>

<template>
  <v-main>
    <v-empty-state :icon="mdiCloudOffOutline" :text="$t('errors.offlineStart')" class="fill-height">
      <template #title>
        <h1 class="text-headline-small font-weight-bold mb-2">{{ $t('errors.offlineTitle') }}</h1>
      </template>
      <template #actions>
        <v-btn v-if="auth.status === 'offline'" variant="text" color="primary" :to="{ name: 'recipes' }">
          {{ $t('errors.offlineSaved') }}
        </v-btn>
        <v-btn variant="flat" color="primary" :loading="checking" @click="retry">{{ $t('common.retry') }}</v-btn>
      </template>
    </v-empty-state>
  </v-main>
</template>
