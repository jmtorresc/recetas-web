<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppLogo from '@/components/AppLogo.vue'
import { returnPath } from '@/lib/returnPath'
import { useAuthStore } from './store'

const auth = useAuthStore()
const route = useRoute()

const returnTo = computed(() => returnPath(route.query))
</script>

<template>
  <v-main class="welcome">
    <div class="welcome__panel">
      <v-card max-width="440" class="pa-8 pa-sm-10" elevation="0">
        <div class="d-flex align-center ga-3 mb-8">
          <AppLogo :size="52" />
          <span class="brand">{{ $t('app.name') }}</span>
        </div>
        <h1 class="text-headline-medium font-weight-bold mb-3">{{ $t('welcome.title') }}</h1>
        <p class="text-body-large text-medium-emphasis mb-8">{{ $t('welcome.body') }}</p>
        <v-alert v-if="route.query.error" type="error" variant="tonal" class="mb-6" :text="$t('welcome.error')" />
        <v-btn color="primary" size="x-large" block @click="auth.login({ returnTo })">{{ $t('welcome.login') }}</v-btn>
      </v-card>
    </div>
  </v-main>
</template>

<style scoped>
.welcome {
  background: #101423 url('@/assets/arandanos.webp') center / cover;
}
.welcome__panel {
  min-height: 100dvh;
  display: grid;
  place-items: center;
  padding: 24px;
  background: linear-gradient(120deg, rgb(16 20 35 / 0.72), rgb(38 45 71 / 0.25));
}
.brand {
  font-size: 1.35rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
/* En pantallas anchas, a un lado: la foto también se ve */
@media (min-width: 1145px) {
  .welcome__panel {
    justify-items: start;
    padding-inline-start: 9vw;
  }
}
</style>
