import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { Account } from '@/api/types'
import { read, write } from '@/lib/storage'
import { setLocale } from '@/plugins/i18n'
import { vuetify } from '@/plugins/vuetify'

export const THEMES = ['system', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]

/** Ajustes de este navegador. Lo que no se ha elegido aquí sale de la cuenta. */
export const usePreferencesStore = defineStore('preferences', () => {
  const theme = ref<Theme>('system')
  /** Menú lateral minimizado; `null`, según el ancho de la pantalla. */
  const menuCollapsed = ref<boolean | null>({ yes: true, no: false }[read('menu-collapsed') ?? ''] ?? null)

  function applyTheme(value: string): void {
    const next = THEMES.find((candidate) => candidate === value)
    if (!next) return
    theme.value = next
    void vuetify.theme.change(next)
  }

  function chooseTheme(value: Theme): void {
    applyTheme(value)
    write('theme', value)
  }

  function chooseLocale(value: string): void {
    setLocale(value)
    write('locale', value)
  }

  function chooseMenuCollapsed(value: boolean): void {
    menuCollapsed.value = value
    write('menu-collapsed', value ? 'yes' : 'no')
  }

  function followAccount(account: Account): void {
    if (!read('theme')) applyTheme(account.theme)
    if (!read('locale')) setLocale(account.locale)
  }

  applyTheme(read('theme') ?? 'system')
  setLocale(read('locale') ?? '')

  return { theme, menuCollapsed, chooseTheme, chooseLocale, chooseMenuCollapsed, followAccount }
})
