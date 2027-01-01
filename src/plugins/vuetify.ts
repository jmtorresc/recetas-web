import 'vuetify/styles'
import { watch } from 'vue'
import { createVuetify } from 'vuetify'
import { md3 } from 'vuetify/blueprints'
import { aliases, mdi } from 'vuetify/iconsets/mdi-svg'
import { en, es } from 'vuetify/locale'
import { i18n } from './i18n'

/** Nonce de la CSP que pone nginx en cada respuesta: los estilos del tema lo necesitan. */
const nonce = document.querySelector<HTMLMetaElement>('meta[name="csp-nonce"]')?.content

/**
 * Material 3 con la paleta Blueberry (tarjeta #6): noche #262d47, ciruela #7c5f7d, arándano #7786ad,
 * flor #d1b9c6 y niebla #c2c7dd. Son los mismos tonos que las pantallas de acceso de la API
 * (Api/public/css/acceso.css), ajustados donde el original no llega al contraste AA.
 */
export const vuetify = createVuetify({
  blueprint: md3,
  icons: { defaultSet: 'mdi', aliases, sets: { mdi } },
  locale: { locale: i18n.global.locale.value, fallback: 'en', messages: { es, en } },
  theme: {
    defaultTheme: 'system',
    cspNonce: nonce && !nonce.startsWith('__') ? nonce : undefined,
    themes: {
      light: {
        dark: false,
        colors: {
          primary: '#414d77',
          secondary: '#705471',
          accent: '#7786ad',
          background: '#eef0f7',
          surface: '#ffffff',
          'surface-variant': '#dfe2f0',
          'on-surface-variant': '#3a4468',
          'on-background': '#262d47',
          'on-surface': '#262d47',
          header: '#262d47',
          'on-header': '#ffffff',
          error: '#b3261e',
          success: '#1f6b45',
          warning: '#8a5a00',
          info: '#414d77',
        },
        variables: { 'medium-emphasis-opacity': 0.74, 'border-color': '#262d47', 'border-opacity': 0.12 },
      },
      dark: {
        dark: true,
        colors: {
          primary: '#c2c7dd',
          secondary: '#d1b9c6',
          accent: '#7786ad',
          background: '#161a2b',
          surface: '#1f2540',
          'surface-variant': '#343c5c',
          'on-surface-variant': '#c2c7dd',
          'on-background': '#eceef6',
          'on-surface': '#eceef6',
          header: '#101423',
          'on-header': '#eceef6',
          error: '#ff9a93',
          success: '#86d6aa',
          warning: '#e9c46a',
          info: '#c2c7dd',
        },
        variables: { 'medium-emphasis-opacity': 0.74, 'border-color': '#c2c7dd', 'border-opacity': 0.14 },
      },
    },
  },
  defaults: {
    VBtn: { rounded: 'pill' },
    VCard: { rounded: 'xl' },
    VChip: { rounded: 'pill' },
    VDialog: { maxWidth: 480 },
    VTextField: { variant: 'outlined' },
    VSelect: { variant: 'outlined', density: 'comfortable' },
  },
})

// El color de la barra del sistema (en el móvil y con la web instalada), el de la barra de arriba
watch(
  vuetify.theme.current,
  ({ colors }) => {
    for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'))
      meta.content = colors.header as string
  },
  { immediate: true },
)

// Los textos propios de Vuetify (paginación, cerrar…) van en el idioma de la web
watch(i18n.global.locale, (locale) => (vuetify.locale.current.value = locale))
