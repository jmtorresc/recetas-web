<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import LoadingRings from '@/components/LoadingRings.vue'
import { useAuthStore } from './store'

const auth = useAuthStore()
const router = useRouter()

onMounted(async () => {
  let returnTo: string
  try {
    returnTo = await auth.handleCallback(new URLSearchParams(window.location.search))
  } catch (error) {
    // Recarga de una vuelta ya procesada: si la sesión del servidor sigue abierta, se recupera
    if (error instanceof Error && error.message === 'stale') {
      await auth.restore('/')
      await router.replace({ name: 'welcome' })
      return
    }
    // El código ha caducado o el state no coincide
    void auth.forget('anonymous')
    await router.replace({ name: 'welcome', query: { error: '1' } })
    return
  }
  if (auth.status === 'anonymous')
    await router.replace({ name: 'welcome', query: returnTo === '/' ? {} : { ir: returnTo } })
  else await router.replace(returnTo)
})
</script>

<template>
  <v-main class="d-flex align-center justify-center fill-height">
    <LoadingRings />
  </v-main>
</template>
