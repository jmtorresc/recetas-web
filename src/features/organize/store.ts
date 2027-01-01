import { defineStore } from 'pinia'
import { api } from '@/api/http'
import type { Resource } from '@/api/resource'
import { changeRecipes } from '@/api/saved'
import type { Category, Source, SourceType, Tag } from '@/api/types'
import { useRecipesStore } from '@/features/recipes/store'
import { byName } from '@/lib/text'
import { useCatalogStore } from '@/stores/catalog'

/** Lo que comparten todas las recetas y organiza quien administra. */
export const KINDS = ['categories', 'tags', 'sources'] as const
export type Kind = (typeof KINDS)[number]
export type Entry = Category | Tag | Source
/** Lo que se envía de una entrada: cada catálogo tiene lo suyo. */
export interface EntryBody {
  name: string
  icon?: string | null
  type?: SourceType
  url?: string | null
}

/**
 * Los cambios en las categorías, las etiquetas y las fuentes. Al hacer uno se ve en toda la web, también en las
 * recetas guardadas para leer sin conexión.
 */
export const useOrganizeStore = defineStore('organize', () => {
  const catalog = useCatalogStore()
  const recipes = useRecipesStore()

  const RELOAD = { categories: catalog.loadCategories, tags: catalog.loadTags, sources: catalog.loadSources }
  const listOf = (kind: Kind) => catalog[kind] as Resource<Entry[]>

  function show(kind: Kind, entries: Entry[]): void {
    const position = (entry: Entry) => ('position' in entry ? entry.position : 0)
    listOf(kind).data = [...entries].sort((a, b) => position(a) - position(b) || byName(a, b))
  }

  /** Si algo no sale bien, la lista se vuelve a pedir: puede que otra persona la haya cambiado. */
  async function send(kind: Kind, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: object): Promise<Entry> {
    try {
      return (await api<{ data: Entry } | undefined>(`/${kind}${path}`, { method, body }))?.data as Entry
    } catch (error) {
      void RELOAD[kind](0)
      throw error
    }
  }

  /** Pone lo que ha cambiado en las recetas que lo llevan, o se lo quita. */
  function changeUses(kind: Kind, id: string, entry: Entry | null): void {
    recipes.forget()
    void changeRecipes((recipe) => {
      if (kind === 'tags') {
        if (!recipe.tags.some((tag) => tag.id === id)) return null
        return { tags: recipe.tags.flatMap((tag) => (tag.id === id ? ((entry as Tag | null) ?? []) : tag)) }
      }
      const field = kind === 'categories' ? 'category' : 'source'
      return recipe[field]?.id === id ? { [field]: entry } : null
    })
  }

  async function add(kind: Kind, body: EntryBody): Promise<Entry> {
    // Una categoría nueva va detrás de las demás
    const last = Math.max(0, ...(catalog.categories.data ?? []).map(({ position }) => position))
    const entry = await send(kind, 'POST', '', kind === 'categories' ? { ...body, position: last + 1 } : body)
    show(kind, [...(listOf(kind).data ?? []), { ...entry, recipes_count: 0 }])
    return entry
  }

  async function change(kind: Kind, id: string, body: EntryBody): Promise<Entry> {
    const entry = await send(kind, 'PATCH', `/${id}`, body)
    show(kind, listOf(kind).data?.map((item) => (item.id === id ? { ...item, ...entry } : item)) ?? [])
    changeUses(kind, id, entry)
    return entry
  }

  async function remove(kind: Kind, id: string): Promise<void> {
    await send(kind, 'DELETE', `/${id}`)
    listOf(kind).data = listOf(kind).data?.filter((item) => item.id !== id) ?? []
    changeUses(kind, id, null)
  }

  /** Los cambios de orden, uno detrás de otro: quien usa el teclado hace varios seguidos. */
  let queue = Promise.resolve()

  /** Pone las categorías en otro orden. Se ve al momento, y solo se envían las que cambian de número. */
  function reorder(ids: string[]): Promise<void> {
    const known = new Map(catalog.categories.data?.map((category) => [category.id, category]))
    catalog.categories.data = ids.flatMap((id) => known.get(id) ?? [])
    const done = queue.then(sendOrder)
    queue = done.catch(() => undefined)
    return done
  }

  async function sendOrder(): Promise<void> {
    const order = [...(catalog.categories.data ?? [])]
    const positions = new Map<string, number>()
    try {
      for (const [index, category] of order.entries()) {
        const position = index + 1
        if (category.position === position) continue
        await send('categories', 'PATCH', `/${category.id}`, { position })
        category.position = position
        positions.set(category.id, position)
      }
    } catch (error) {
      // Lo que se ve, según lo que sí se ha guardado
      show('categories', catalog.categories.data ?? [])
      throw error
    } finally {
      if (positions.size)
        void changeRecipes(({ category }) => {
          const position = category && positions.get(category.id)
          return position ? { category: { ...category, position } } : null
        })
    }
  }

  return { add, change, remove, reorder }
})
