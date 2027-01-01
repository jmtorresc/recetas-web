import type { RouteLocationRaw } from 'vue-router'
import { api } from '@/api/http'
import type { Page, RecipeSummary } from '@/api/types'
import { forget, read, write } from '@/lib/storage'
import { useCatalogStore } from '@/stores/catalog'
import { useConnectionStore } from '@/stores/connection'
import { fromRoute, toRoute } from './filters'
import { savedPage } from './offline'
import { highlight } from './search'

/** Lo que propone el buscador: con `to`, un sitio al que ir; sin él, algo que buscar. */
export interface Suggestion {
  kind: 'recent' | 'recipe' | 'ingredient' | 'category' | 'tag'
  text: string
  to?: RouteLocationRaw
}

const RECENT = 'searches'
const MAX_RECENT = 8
const MAX_RECIPES = 5
const MAX_OTHERS = 3

/** Las últimas búsquedas hechas en este navegador, la más reciente primero. */
export function recentSearches(): string[] {
  try {
    const saved: unknown = JSON.parse(read(RECENT) ?? '[]')
    return Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}

export function rememberSearch(q: string): void {
  const same = (item: string) => item.toLowerCase() === q.toLowerCase()
  write(RECENT, JSON.stringify([q, ...recentSearches().filter((item) => !same(item))].slice(0, MAX_RECENT)))
}

export const forgetSearches = (): void => forget(RECENT)

/** Que todas las palabras escritas estén en el nombre. */
function named(name: string, q: string): boolean {
  const pieces = highlight(name, q).filter(({ found }) => found)
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => pieces.some((piece) => highlight(piece.text, word).some(({ found }) => found)))
}

/** Recetas, ingredientes, categorías y etiquetas que se llaman como lo que se está escribiendo. */
export async function suggest(q: string, signal: AbortSignal): Promise<Suggestion[]> {
  const catalog = useCatalogStore()
  const recipes = async (): Promise<RecipeSummary[]> => {
    const page = useConnectionStore().offline
      ? await savedPage({ ...fromRoute({}), q })
      : await api<Page<RecipeSummary>>('/recipes', { query: { q, per_page: 15 }, signal })
    return page.data
  }
  // Si una de las dos cosas falla, se propone la otra
  const [found] = await Promise.all([recipes().catch(() => []), catalog.loadIngredients().catch(() => undefined)])
  const pick = <T extends { name: string }>(items: T[] | null, make: (item: T) => Suggestion) =>
    (items ?? [])
      .filter(({ name }) => named(name, q))
      .slice(0, MAX_OTHERS)
      .map(make)
  const used = <T extends { recipes_count?: number }>(items: T[] | null) =>
    items?.filter((item) => item.recipes_count !== 0) ?? null
  return [
    ...found
      .filter(({ title }) => named(title, q))
      .slice(0, MAX_RECIPES)
      .map(({ id, title }): Suggestion => ({ kind: 'recipe', text: title, to: { name: 'recipe', params: { id } } })),
    ...pick(catalog.ingredients.data, ({ name }) => ({ kind: 'ingredient', text: name })),
    ...pick(used(catalog.categories.data), ({ name, slug }) => ({
      kind: 'category',
      text: name,
      to: { name: 'recipes', query: toRoute({ category: slug }) },
    })),
    ...pick(used(catalog.tags.data), ({ name, slug }) => ({
      kind: 'tag',
      text: name,
      to: { name: 'recipes', query: toRoute({ tag: slug }) },
    })),
  ]
}
