<script setup lang="ts">
import {
  mdiAccountCogOutline,
  mdiAccountGroupOutline,
  mdiCellphoneArrowDown,
  mdiDeleteOutline,
  mdiLogout,
  mdiShapeOutline,
  mdiThemeLightDark,
  mdiWeatherNight,
  mdiWhiteBalanceSunny,
} from '@mdi/js'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dropAll } from '@/api/saved'
import { useAuthStore } from '@/features/auth/store'
import { forgetDrafts } from '@/features/recipes/editor/draft'
import { forgetSearches } from '@/features/recipes/suggestions'
import { install, installPrompt } from '@/lib/install'
import { useReadOnly } from '@/lib/readOnly'
import { LOCALES } from '@/plugins/i18n'
import { useCatalogStore } from '@/stores/catalog'
import { THEMES, usePreferencesStore } from '@/stores/preferences'
import AccountAvatar from './AccountAvatar.vue'

const auth = useAuthStore()
const catalog = useCatalogStore()
const preferences = usePreferencesStore()
const route = useRoute()
const router = useRouter()
/** La cuenta y la sesión están en el servidor. */
const readOnly = useReadOnly()

const open = ref(false)

const THEME_ICONS = { system: mdiThemeLightDark, light: mdiWhiteBalanceSunny, dark: mdiWeatherNight }
const LANGUAGES = { es: 'Español', en: 'English' }

/** Se borran en la página de la cuenta, con la contraseña. Aquí no queda copia; si al final no se borran, vuelve a hacerse. */
async function eraseData(url: string): Promise<void> {
  if (route.meta.editor && (await router.push({ name: 'home' }))) return
  forgetSearches()
  await dropAll()
  location.assign(`${url}/datos`)
}

async function logout(): Promise<void> {
  // Salir del editor pregunta por lo que está sin guardar, y se puede cambiar de idea
  if (route.meta.editor && (await router.push({ name: 'home' }))) return
  forgetDrafts()
  forgetSearches()
  await auth.logout()
}
</script>

<template>
  <v-menu v-model="open" :close-on-content-click="false" location="bottom end" offset="8">
    <template #activator="{ props: activator }">
      <v-btn v-bind="activator" icon aria-haspopup="dialog">
        <span class="d-sr-only">{{ $t('user.menu') }}</span>
        <AccountAvatar v-if="auth.account" :account="auth.account" :size="38" />
      </v-btn>
    </template>

    <v-card width="312" class="pa-2" role="dialog" :aria-label="$t('user.menu')">
      <div v-if="auth.account" class="d-flex align-center ga-3 pa-3">
        <AccountAvatar :account="auth.account" :size="44" />
        <div class="overflow-hidden">
          <div class="text-title-medium text-truncate">{{ auth.account.name }}</div>
          <div class="text-body-small text-medium-emphasis text-truncate">{{ auth.account.email }}</div>
        </div>
      </div>
      <v-divider class="mb-3" />

      <div class="px-3 pb-3">
        <div id="menu-theme" class="text-label-large mb-2">{{ $t('user.theme') }}</div>
        <v-btn-toggle
          :model-value="preferences.theme"
          mandatory
          divided
          variant="outlined"
          color="primary"
          density="comfortable"
          class="w-100 mb-4"
          aria-labelledby="menu-theme"
          @update:model-value="preferences.chooseTheme"
        >
          <v-btn
            v-for="theme in THEMES"
            :key="theme"
            :value="theme"
            :aria-label="$t(`user.themes.${theme}`)"
            class="flex-grow-1"
          >
            <v-icon :icon="THEME_ICONS[theme]" />
            <v-tooltip activator="parent" location="bottom" :text="$t(`user.themes.${theme}`)" aria-hidden="true" />
          </v-btn>
        </v-btn-toggle>

        <div id="menu-language" class="text-label-large mb-2">{{ $t('user.language') }}</div>
        <v-btn-toggle
          :model-value="$i18n.locale"
          mandatory
          divided
          variant="outlined"
          color="primary"
          density="comfortable"
          class="w-100"
          aria-labelledby="menu-language"
          @update:model-value="preferences.chooseLocale"
        >
          <v-btn v-for="locale in LOCALES" :key="locale" :value="locale" :lang="locale" class="flex-grow-1 text-none">
            {{ LANGUAGES[locale] }}
          </v-btn>
        </v-btn-toggle>
      </div>

      <v-list nav role="group" tabindex="-1" density="comfortable">
        <v-list-item
          v-if="auth.account?.is_admin"
          :to="{ name: 'organize' }"
          :prepend-icon="mdiShapeOutline"
          :title="$t('organize.title')"
          :disabled="readOnly"
          tabindex="0"
          @click="open = false"
        />
        <v-list-item
          v-if="auth.account?.is_admin && catalog.server.data"
          :href="`${catalog.server.data.account_url}/usuarios`"
          :prepend-icon="mdiAccountGroupOutline"
          :title="$t('user.users')"
          :disabled="readOnly"
          tabindex="0"
        />
        <v-list-item
          v-if="installPrompt"
          tabindex="0"
          role="button"
          :prepend-icon="mdiCellphoneArrowDown"
          :title="$t('user.install')"
          @click="install"
        />
        <v-list-item
          v-if="catalog.server.data"
          :href="catalog.server.data.account_url"
          :prepend-icon="mdiAccountCogOutline"
          :title="$t('user.account')"
          :disabled="readOnly"
          tabindex="0"
        />
        <v-list-item
          v-if="catalog.server.data"
          tabindex="0"
          role="button"
          :prepend-icon="mdiDeleteOutline"
          :title="$t('user.eraseData')"
          :disabled="readOnly"
          @click="eraseData(catalog.server.data.account_url)"
        />
        <v-list-item
          tabindex="0"
          role="button"
          :prepend-icon="mdiLogout"
          :title="$t('user.logout')"
          :subtitle="readOnly ? $t('user.needsConnection') : undefined"
          :disabled="readOnly"
          :aria-disabled="readOnly || undefined"
          @click="logout"
        />
      </v-list>
    </v-card>
  </v-menu>
</template>
