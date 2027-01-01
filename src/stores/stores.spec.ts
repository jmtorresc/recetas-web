import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { api } from '@/api/http'
import type { Account } from '@/api/types'
import { i18n } from '@/plugins/i18n'
import { vuetify } from '@/plugins/vuetify'
import { useCatalogStore } from './catalog'
import { usePreferencesStore } from './preferences'

vi.mock('@/api/http', () => ({ api: vi.fn() }))
const request = vi.mocked(api)
const account = (theme: string, locale: string) => ({ theme, locale }) as Account

beforeEach(() => {
  localStorage.clear()
  request.mockReset()
  setActivePinia(createPinia())
})

describe('los ajustes', () => {
  it('son los de la cuenta mientras no se elijan en este navegador', () => {
    const preferences = usePreferencesStore()
    preferences.followAccount(account('dark', 'en'))
    expect(preferences.theme).toBe('dark')
    expect(vuetify.theme.name.value).toBe('dark')
    expect(i18n.global.locale.value).toBe('en')
    expect(document.documentElement.lang).toBe('en')

    preferences.chooseTheme('light')
    preferences.chooseLocale('es')
    preferences.followAccount(account('dark', 'en'))
    expect(preferences.theme).toBe('light')
    expect(i18n.global.locale.value).toBe('es')
  })

  it('se recuerdan al volver', () => {
    const first = usePreferencesStore()
    first.chooseTheme('dark')
    first.chooseMenuCollapsed(true)
    setActivePinia(createPinia())
    const again = usePreferencesStore()
    expect(again.theme).toBe('dark')
    expect(again.menuCollapsed).toBe(true)
  })

  it('un tema o un idioma que la web no conoce no cambia nada', () => {
    const preferences = usePreferencesStore()
    preferences.chooseTheme('light')
    localStorage.clear()
    preferences.followAccount(account('sepia', 'fr'))
    expect(preferences.theme).toBe('light')
    expect(i18n.global.locale.value).toBe('es')
  })

  it('la barra del sistema va del color de la de arriba', async () => {
    document.head.innerHTML = '<meta name="theme-color" content="#000000" />'
    const preferences = usePreferencesStore()
    const color = () => document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!.content
    for (const [theme, expected] of [
      ['dark', '#101423'],
      ['light', '#262d47'],
      ['dark', '#101423'],
    ] as const) {
      preferences.chooseTheme(theme)
      await nextTick()
      expect(color()).toBe(expected)
    }
  })
})

describe('los catálogos', () => {
  it('se piden una vez y valen cinco minutos', async () => {
    vi.useFakeTimers()
    request.mockResolvedValue({ data: [{ id: 'c', slug: 'dulces', name: 'Dulces' }] })
    const catalog = useCatalogStore()
    await Promise.all([catalog.loadCategories(), catalog.loadCategories()])
    await catalog.loadCategories()
    expect(request).toHaveBeenCalledTimes(1)
    expect(catalog.bySlug.get('dulces')?.name).toBe('Dulces')

    vi.advanceTimersByTime(6 * 60_000)
    await catalog.loadCategories()
    expect(request).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })

  it('un ingrediente nuevo queda en la lista sin volver a pedirla', async () => {
    request.mockResolvedValueOnce({ data: { id: 'i', name: 'Cúrcuma' } })
    const catalog = useCatalogStore()
    await expect(catalog.addIngredient('Cúrcuma')).resolves.toMatchObject({ id: 'i' })
    expect(request).toHaveBeenCalledWith('/ingredients', { method: 'POST', body: { name: 'Cúrcuma' } })
    expect(catalog.ingredients.data?.map(({ name }) => name)).toEqual(['Cúrcuma'])
  })
})
