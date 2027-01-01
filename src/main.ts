import { createPinia } from 'pinia'
import { createApp } from 'vue'
import { configureHttp } from '@/api/http'
import { useAuthStore } from '@/features/auth/store'
import { installFocusReturn } from '@/lib/focusReturn'
import { listenForInstall } from '@/lib/install'
import { watchForNewVersion } from '@/lib/newVersion'
import { i18n } from '@/plugins/i18n'
import { vuetify } from '@/plugins/vuetify'
import { router } from '@/router'
import { installTransitions } from '@/router/transitions'
import { useConnectionStore } from '@/stores/connection'
import { usePreferencesStore } from '@/stores/preferences'
import App from './App.vue'
import './styles/main.css'

listenForInstall()
if (import.meta.env.PROD) watchForNewVersion()

const app = createApp(App)
app.use(createPinia()).use(i18n).use(vuetify)

const auth = useAuthStore()
configureHttp({
  getToken: () => auth.getToken(),
  onUnauthorized: () => auth.refresh(),
  locale: () => i18n.global.locale.value,
  onReached: (reached) => useConnectionStore().report(reached),
})
usePreferencesStore()

installTransitions(router)
app.use(router).mount('#app')
// Al cerrar un diálogo o un menú, el foco vuelve a quien lo abrió (WCAG 2.4.3)
installFocusReturn()

// Cuando la página ya está: guardar los ficheros no compite con cargarla. Sin él, la web funciona igual
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined))
}
