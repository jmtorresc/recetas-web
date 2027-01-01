import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/api/http'
import type { RecipeSummary } from '@/api/types'
import { dayText, isoDay } from '@/lib/day'
import { useRecipesStore } from './store'

vi.mock('@/api/http', () => ({ api: vi.fn() }))
const request = vi.mocked(api)

const recipe = (personal = {}): RecipeSummary =>
  ({
    ...{ id: 'r1', average_rating: null, ratings_count: 0 },
    personal: { is_favorite: false, rating: null, notes: null, last_cooked_on: null, times_cooked: 0, ...personal },
  }) as RecipeSummary

/** Una respuesta que llega cuando se quiera. */
function later<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: Error) => void
  const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]))
  return { promise, resolve, reject }
}

/** El almacén con una página del recetario ya cargada. */
async function loaded() {
  const store = useRecipesStore()
  request.mockResolvedValueOnce({ data: [recipe()] })
  const page = store.page({ q: '', category: '', tag: '', favorite: false, sort: '', page: 1 })
  await vi.waitFor(() => expect(page.data).not.toBeNull())
  return { store, page, shown: () => page.data!.data[0]! }
}

describe('lo que se apunta de una receta', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    request.mockReset()
  })

  it('se ve antes de que responda la API, y al terminar queda lo que ella diga', async () => {
    const { store, page, shown } = await loaded()
    const answer = later<{ data: RecipeSummary }>()
    request.mockReturnValueOnce(answer.promise)
    const done = store.annotate(shown(), { rating: 4 })
    expect(shown().personal.rating).toBe(4)
    expect(shown().average_rating).toBeNull()

    answer.resolve({ data: { ...recipe({ rating: 4 }), average_rating: 4.5, ratings_count: 2 } })
    await done
    await vi.waitFor(() => expect(shown().average_rating).toBe(4.5))
    // La próxima vez que se mire el listado se vuelve a pedir
    expect(page.loadedAt).toBe(0)
  })

  it('si falla, vuelve a como estaba', async () => {
    const { store, shown } = await loaded()
    request.mockRejectedValueOnce(new Error('sin red'))
    const done = store.annotate(shown(), { is_favorite: true })
    expect(shown().personal.is_favorite).toBe(true)
    await expect(done).rejects.toThrow('sin red')
    await vi.waitFor(() => expect(shown().personal.is_favorite).toBe(false))
  })

  it('los cambios seguidos van de uno en uno y manda el último que se ha guardado', async () => {
    const { store, shown } = await loaded()
    const [first, second] = [later<{ data: RecipeSummary }>(), later<{ data: RecipeSummary }>()]
    request.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
    const saved = store.annotate(shown(), { is_favorite: true })
    const failed = store.annotate(shown(), { is_favorite: false }).catch(() => 'falla')
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2))

    first.resolve({ data: recipe({ is_favorite: true }) })
    await saved
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3))
    // Aún falta uno: sigue a la vista lo que se ha pedido
    expect(shown().personal.is_favorite).toBe(false)

    second.reject(new Error('sin red'))
    expect(await failed).toBe('falla')
    await vi.waitFor(() => expect(shown().personal.is_favorite).toBe(true))
  })

  it('apunta y quita el día de hoy', async () => {
    const { store, shown } = await loaded()
    request.mockResolvedValueOnce({ data: recipe({ last_cooked_on: '2026-12-24', times_cooked: 1 }) })
    await store.setCooked(shown(), '2026-12-24', true)
    expect(request).toHaveBeenLastCalledWith('/recipes/r1/cooked', { method: 'POST', body: { date: '2026-12-24' } })
    request.mockResolvedValueOnce({ data: recipe() })
    await store.setCooked(shown(), '2026-12-24', false)
    expect(request).toHaveBeenLastCalledWith('/recipes/r1/cooked/2026-12-24', { method: 'DELETE' })
    await vi.waitFor(() => expect(shown().personal.times_cooked).toBe(0))
  })
})

describe('los días', () => {
  it('son los de quien mira, no los de Greenwich', () => {
    expect(isoDay(new Date(2026, 0, 5, 0, 30))).toBe('2026-01-05')
    expect(isoDay(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31')
    expect(dayText('2026-12-03', 'es')).toBe('3 de diciembre de 2026')
  })
})
