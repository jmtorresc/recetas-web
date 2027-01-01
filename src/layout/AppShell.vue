<script setup lang="ts">
import { mdiHeartOutline, mdiHomeOutline, mdiShapeOutline, mdiSilverwareForkKnife } from '@mdi/js'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useDisplay } from 'vuetify'
import AppLogo from '@/components/AppLogo.vue'
import { useAuthStore } from '@/features/auth/store'
import SessionExpiredDialog from '@/features/errors/SessionExpiredDialog.vue'
import { fromRoute, toRoute } from '@/features/recipes/filters'
import { useCatalogStore } from '@/stores/catalog'
import { useConnectionStore } from '@/stores/connection'
import { usePreferencesStore } from '@/stores/preferences'
import AppNotices from './AppNotices.vue'
import AppSidebar from './AppSidebar.vue'
import UserMenu from './UserMenu.vue'

const auth = useAuthStore()
const catalog = useCatalogStore()
const connection = useConnectionStore()
const preferences = usePreferencesStore()
const route = useRoute()
const { smAndDown } = useDisplay()
/** En el móvil las categorías están en un cajón que se abre desde la barra de abajo. */
const drawer = ref(false)
/** Favoritas es el mismo recetario con un filtro, así que cuál es el actual no lo sabe el router. */
const links = computed(() => {
  const browsing = route.name === 'recipes'
  const { favorite } = fromRoute(route.query)
  return [
    { key: 'home', icon: mdiHomeOutline, to: { name: 'home' as const }, active: route.name === 'home' },
    {
      key: 'recipes',
      icon: mdiSilverwareForkKnife,
      to: { name: 'recipes' as const },
      active: browsing && !favorite,
    },
    {
      key: 'favorites',
      icon: mdiHeartOutline,
      to: { name: 'recipes' as const, query: toRoute({ favorite: true }) },
      active: browsing && favorite,
    },
  ]
})

function loadCommon(): void {
  void catalog.loadCategories()
  void catalog.loadTags()
  void catalog.loadServer()
  // Si falla, el menú de la cuenta sale sin nombre; el resto de la web no depende de esto
  if (!auth.account) auth.loadAccount().then(preferences.followAccount, () => undefined)
}
onMounted(loadCommon)
watch(
  () => connection.offline,
  (offline) => !offline && loadCommon(),
)
</script>

<template>
  <a href="#contenido" class="skip-link">{{ $t('nav.skip') }}</a>

  <v-app-bar color="header" flat height="64">
    <router-link :to="{ name: 'home' }" class="brand">
      <AppLogo :size="38" />
      <span>{{ $t('app.name') }}</span>
    </router-link>
    <v-spacer />
    <UserMenu class="me-3" />
  </v-app-bar>

  <AppSidebar v-model="drawer" :mobile="smAndDown" />

  <v-main id="contenido" tabindex="-1">
    <AppNotices />
    <router-view :key="route.meta.editor ? route.path : undefined" />
  </v-main>

  <!-- El modo cocina (?paso=) y el editor ocupan la pantalla entera -->
  <v-bottom-navigation
    v-if="smAndDown && !route.query.paso && !route.meta.editor"
    tag="nav"
    class="bar"
    height="64"
    grow
    :aria-label="$t('nav.main')"
  >
    <v-btn
      v-for="link in links"
      :key="link.key"
      :to="link.to"
      :active="link.active"
      :aria-current="link.active ? 'page' : 'false'"
      rounded="0"
      :ripple="false"
    >
      <v-icon :icon="link.icon" class="bar__icon" />
      <span>{{ $t(`nav.${link.key}`) }}</span>
    </v-btn>
    <v-btn
      rounded="0"
      :ripple="false"
      :active="drawer"
      aria-haspopup="true"
      :aria-expanded="drawer"
      @click="drawer = !drawer"
    >
      <v-icon :icon="mdiShapeOutline" class="bar__icon" />
      <span>{{ $t('nav.categories') }}</span>
    </v-btn>
  </v-bottom-navigation>

  <SessionExpiredDialog />
</template>

<style scoped>
.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 6px 10px;
  margin-inline-start: 8px;
  border-radius: 12px;
  color: inherit;
  text-decoration: none;
  font-size: 1.15rem;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}
.skip-link {
  position: fixed;
  z-index: 3000;
  top: 8px;
  left: 8px;
  padding: 10px 18px;
  border-radius: 999px;
  color: rgb(var(--v-theme-on-primary));
  background: rgb(var(--v-theme-primary));
  transform: translateY(-200%);
}
.skip-link:focus {
  transform: none;
}
/* Como en Material 3: lo que se está viendo lleva el icono en una píldora, no la celda entera rellena */
.bar .v-btn {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  font-size: 0.75rem;
}
.bar .v-btn :deep(.v-btn__overlay) {
  opacity: 0;
}
.bar__icon {
  width: 64px;
  height: 32px;
  margin-bottom: 2px;
  border-radius: 999px;
  transition: background 0.2s;
}
.bar .v-btn:hover .bar__icon {
  background: rgba(var(--v-theme-on-surface), 0.08);
}
.bar .v-btn--active {
  color: rgb(var(--v-theme-on-surface));
  font-weight: 700;
}
.bar .v-btn--active .bar__icon,
.bar .v-btn--active:hover .bar__icon {
  color: rgb(var(--v-theme-on-surface-variant));
  background: rgb(var(--v-theme-surface-variant));
}
#contenido:focus {
  outline: none;
}
</style>
