import type { LocationQuery, LocationQueryRaw } from 'vue-router'
import type { RecipeQuery, RecipeSort } from '@/api/types'

export const PER_PAGE = 24
export const SORTS = [
  'title',
  '-title',
  '-average_rating',
  '-created_at',
  '-updated_at',
] as const satisfies readonly RecipeSort[]
export type Sort = (typeof SORTS)[number]

/** Lo que se está viendo del recetario. Vive en la dirección: se puede enlazar y volver atrás. */
export interface RecipeFilters {
  q: string
  /** Slug de la categoría. */
  category: string
  /** Slug de la etiqueta. */
  tag: string
  /** Solo las favoritas de la cuenta. */
  favorite: boolean
  /** Vacío, el de la API: por relevancia al buscar y por título si no. */
  sort: Sort | ''
  page: number
}

const text = (value: LocationQuery[string] | undefined): string =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? ''

export function fromRoute(query: LocationQuery): RecipeFilters {
  const page = Number.parseInt(text(query.pagina), 10)
  return {
    q: text(query.q).slice(0, 200),
    category: text(query.categoria).slice(0, 64),
    tag: text(query.etiqueta).slice(0, 64),
    favorite: text(query.favoritas) === '1',
    sort: SORTS.find((sort) => sort === text(query.orden)) ?? '',
    page: page > 1 ? page : 1,
  }
}

/** Solo lo que se aparta de lo normal, para que la dirección sea corta. */
export function toRoute(filters: Partial<RecipeFilters>): LocationQueryRaw {
  return {
    ...(filters.q && { q: filters.q }),
    ...(filters.category && { categoria: filters.category }),
    ...(filters.tag && { etiqueta: filters.tag }),
    ...(filters.favorite && { favoritas: '1' }),
    ...(filters.sort && { orden: filters.sort }),
    ...(filters.page && filters.page > 1 && { pagina: String(filters.page) }),
  }
}

export function toApi(filters: RecipeFilters): RecipeQuery {
  return {
    q: filters.q || undefined,
    category: filters.category || undefined,
    tag: filters.tag || undefined,
    favorite: filters.favorite || undefined,
    sort: filters.sort || undefined,
    page: filters.page,
    per_page: PER_PAGE,
  }
}
