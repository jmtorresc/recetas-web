import { savedRecipes } from '@/api/saved'
import type { Category, Page, Recipe, RecipeSummary, Tag } from '@/api/types'
import { byName, fold } from '@/lib/text'
import { PER_PAGE, type RecipeFilters, type Sort } from './filters'
import { search } from './search'

/** El recetario sin la API: las recetas guardadas, con los mismos filtros y el mismo orden que daría ella. */

type Order = (a: Recipe, b: Recipe) => number

const byId: Order = (a, b) => (a.id < b.id ? -1 : 1)
const byTitle: Order = (a, b) => fold(a.title).localeCompare(fold(b.title), 'es')
/** Las que nadie ha valorado, al final. A igual media, la que tiene más valoraciones. */
const byRating: Order = (a, b) =>
  (b.average_rating ?? 0) - (a.average_rating ?? 0) || b.ratings_count - a.ratings_count || byTitle(a, b)

const ORDERS: Record<Sort, Order> = {
  title: byTitle,
  '-title': (a, b) => byTitle(b, a),
  '-average_rating': byRating,
  '-created_at': (a, b) => b.created_at.localeCompare(a.created_at),
  '-updated_at': (a, b) => b.updated_at.localeCompare(a.updated_at),
}

/**
 * Lo que tiene ese nombre en la dirección. Se compara por identificador: si le han cambiado el nombre, unas
 * recetas se guardaron con el de antes y otras con el de ahora.
 */
const idsOf = (entries: Tag[], slug: string) =>
  new Set(entries.filter((entry) => entry.slug === slug).map(({ id }) => id))
const categoriesOf = (recipes: Recipe[]): Category[] => recipes.flatMap(({ category }) => category ?? [])
const tagsOf = (recipes: Recipe[]): Tag[] => recipes.flatMap(({ tags }) => tags)

export function pageOf(recipes: Recipe[], filters: RecipeFilters): Page<RecipeSummary> {
  const { q, category, tag, favorite, sort, page } = filters
  const scores = q ? search(recipes, q) : null
  const inCategory = category ? idsOf(categoriesOf(recipes), category) : null
  const withTag = tag ? idsOf(tagsOf(recipes), tag) : null
  const found = recipes.filter(
    (recipe) =>
      (!inCategory || (recipe.category && inCategory.has(recipe.category.id))) &&
      (!withTag || recipe.tags.some(({ id }) => withTag.has(id))) &&
      (!favorite || recipe.personal.is_favorite) &&
      (!scores || scores.has(recipe)),
  )
  const relevance: Order = (a, b) => (sort || !scores ? 0 : scores.get(b)! - scores.get(a)!)
  found.sort((a, b) => relevance(a, b) || ORDERS[sort || 'title'](a, b) || byId(a, b))
  const before = (page - 1) * PER_PAGE
  const data = found.slice(before, before + PER_PAGE)
  return {
    data,
    meta: {
      ...{ current_page: page, last_page: Math.max(1, Math.ceil(found.length / PER_PAGE)) },
      ...{ per_page: PER_PAGE, total: found.length },
      ...(data.length ? { from: before + 1, to: before + data.length } : { from: null, to: null }),
    },
  }
}

export const savedPage = async (filters: RecipeFilters) => pageOf(await savedRecipes(), filters)

/** Lo que llevan las recetas guardadas, con cuántas hay de cada cosa. El nombre, el de la última que se guardó. */
function counted<T extends Tag>(entries: T[]): T[] {
  const found = new Map<string, T>()
  for (const entry of entries)
    found.set(entry.id, { ...entry, recipes_count: (found.get(entry.id)?.recipes_count ?? 0) + 1 })
  return [...found.values()]
}

export const savedCategories = async (): Promise<Category[]> =>
  counted(categoriesOf(await savedRecipes())).sort((a, b) => a.position - b.position || byName(a, b))

export const savedTags = async (): Promise<Tag[]> => counted(tagsOf(await savedRecipes())).sort(byName)
