import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import es from '@/locales/es.json'

export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]

const initial: Locale = navigator.language.toLowerCase().startsWith('en') ? 'en' : 'es'

export const i18n = createI18n({
  legacy: false,
  locale: initial,
  fallbackLocale: 'es',
  messages: { es, en },
})

/** Cambia el idioma de la web, también para los lectores de pantalla. */
export function setLocale(locale: string): void {
  const next = LOCALES.find((candidate) => candidate === locale)
  if (!next) return
  i18n.global.locale.value = next
  document.documentElement.lang = next
}
setLocale(initial)
