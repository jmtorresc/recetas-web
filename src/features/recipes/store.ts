import { defineStore } from 'pinia'
import { ApiError } from '@/api/error'
import { api } from '@/api/http'
import { createResource, load, showSaved, type Resource } from '@/api/resource'
import { changeRecipe, dropRecipe, keepRecipe, savedRecipe } from '@/api/saved'
import type { Page, Personal, Recipe, RecipeBody, RecipeSummary } from '@/api/types'
import { useAuthStore } from '@/features/auth/store'
import { useCatalogStore } from '@/stores/catalog'
import { toApi, type RecipeFilters } from './filters'
import { savedPage } from './offline'

/** Páginas del recetario y recetas que se recuerdan: volver atrás las enseña al momento. */
const MAX_REMEMBERED = 40
const FRESH_MS = 30_000

/** Lo que cambia en una receta al apuntar algo de ella. */
type Opinion = Pick<RecipeSummary, 'personal' | 'average_rating' | 'ratings_count'>
const opinionOf = ({ personal, average_rating, ratings_count }: RecipeSummary): Opinion => ({
  ...{ personal, average_rating, ratings_count },
})

export const useRecipesStore = defineStore('recipes', () => {
  const pages = new Map<string, Resource<Page<RecipeSummary>>>()
  const recipes = new Map<string, Resource<Recipe>>()

  /** El recurso guardado con esa clave, o uno nuevo. */
  function remember<T>(cache: Map<string, Resource<T>>, key: string): Resource<T> {
    const found = cache.get(key) ?? createResource<T>()
    // Al final del Map: la primera es siempre la que hace más que no se usa
    cache.delete(key)
    cache.set(key, found)
    if (cache.size > MAX_REMEMBERED) cache.delete(cache.keys().next().value!)
    return found
  }

  /** La página que corresponde a unos filtros. La pide si no está o si ya tiene un rato. Sin conexión, de las guardadas. */
  function page(filters: RecipeFilters): Resource<Page<RecipeSummary>> {
    const query = toApi(filters)
    const found = remember(pages, JSON.stringify(query))
    void load(
      found,
      () => api<Page<RecipeSummary>>('/recipes', { query }),
      FRESH_MS,
      () => savedPage(filters),
    )
    return found
  }

  /** Lo que ya se sabe de una receta por haber salido en un listado: se enseña mientras llega entera. */
  function summary(id: string): RecipeSummary | null {
    for (const { data } of pages.values()) {
      const found = data?.data.find((item) => item.id === id)
      if (found) return found
    }
    return null
  }

  /** Una receta completa, con sus ingredientes y sus pasos. Si está guardada, se enseña mientras llega la del servidor. */
  function recipe(id: string): Resource<Recipe> {
    const found = remember(recipes, id)
    const saved = () => savedRecipe(id)
    const fetcher = async () => {
      try {
        return keep(await fetchRecipe(id))
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          // La han borrado: la guardada tampoco vale
          found.data = null
          void dropRecipe(id)
        }
        throw error
      }
    }
    void showSaved(found, saved)
    void load(found, fetcher, FRESH_MS, saved)
    return found
  }

  /** Guarda una receta para leerla sin conexión. Sin sesión, no: puede haberse cerrado mientras llegaba. */
  function keep(recipe: Recipe): Recipe {
    if (useAuthStore().isAuthenticated) void keepRecipe(recipe)
    return recipe
  }

  /** La receta tal como está ahora en el servidor, para cambiarla. */
  const fetchRecipe = async (id: string) => (await api<{ data: Recipe }>(`/recipes/${id}`)).data

  /** Tras un cambio, lo guardado del recetario ya no vale: el orden, los totales y las categorías. */
  function changed(recipe: Recipe): Recipe {
    pages.clear()
    Object.assign(remember(recipes, recipe.id), { data: recipe, error: null, loadedAt: Date.now(), saved: false })
    keep(recipe)
    useCatalogStore().recipesChanged()
    return recipe
  }

  async function create(body: RecipeBody): Promise<Recipe> {
    return changed((await api<{ data: Recipe }>('/recipes', { method: 'POST', body })).data)
  }

  /** Con `version`, la API no guarda si alguien la ha cambiado después de esa. */
  async function update(id: string, body: RecipeBody & { version?: number }): Promise<Recipe> {
    return changed((await api<{ data: Recipe }>(`/recipes/${id}`, { method: 'PATCH', body })).data)
  }

  async function remove(id: string): Promise<void> {
    await api(`/recipes/${id}`, { method: 'DELETE' })
    pages.clear()
    recipes.delete(id)
    void dropRecipe(id)
    useCatalogStore().recipesChanged()
  }

  /** Lo que se recuerda ya no vale: han cambiado las categorías, las etiquetas o las fuentes que llevan. */
  function forget(): void {
    pages.clear()
    recipes.clear()
  }

  async function restore(id: string): Promise<Recipe> {
    return changed((await api<{ data: Recipe }>(`/recipes/${id}/restore`, { method: 'POST' })).data)
  }

  /** Lo que se está guardando de cada receta: lo último que ha confirmado la API y cuántos cambios faltan. */
  const saving = new Map<string, { saved: Opinion; queue: Promise<void>; left: number }>()

  /** Pone lo apuntado en todas las copias de la receta: la de la ficha y las de los listados. */
  function show(id: string, opinion: Partial<Opinion>): void {
    for (const { data } of pages.values())
      for (const item of data?.data ?? []) if (item.id === id) Object.assign(item, opinion)
    const full = recipes.get(id)?.data
    if (full) Object.assign(full, opinion)
  }

  /**
   * Apunta algo de una receta. Se ve al momento, y los cambios de una misma receta se envían de uno en
   * uno: al terminar queda lo que diga la API, que si algo ha fallado es lo de antes.
   */
  async function note(
    recipe: RecipeSummary,
    change: Partial<Personal>,
    send: () => Promise<{ data: RecipeSummary }>,
  ): Promise<void> {
    const { id } = recipe
    const state = saving.get(id) ?? { saved: opinionOf(recipe), queue: Promise.resolve(), left: 0 }
    saving.set(id, state)
    state.left++
    show(id, { personal: { ...recipe.personal, ...change } })
    const request = state.queue.then(send).then(({ data }) => void (state.saved = opinionOf(data)))
    state.queue = request
      .catch(() => undefined)
      .then(() => {
        if (--state.left > 0) return
        saving.delete(id)
        show(id, state.saved)
        void changeRecipe(id, state.saved)
        // Las favoritas y el orden por valoración ya no son los mismos: se piden otra vez al volver a ellos
        for (const page of pages.values()) page.loadedAt = 0
      })
    await request
  }

  /** Marca como favorita, valora o anota una receta. */
  const annotate = (recipe: RecipeSummary, change: Partial<Pick<Personal, 'is_favorite' | 'rating' | 'notes'>>) =>
    note(recipe, change, () => api(`/recipes/${recipe.id}/personal`, { method: 'PATCH', body: change }))

  /** Apunta que se ha cocinado un día (AAAA-MM-DD), o lo quita. */
  function setCooked(recipe: RecipeSummary, day: string, cooked: boolean): Promise<void> {
    const path = `/recipes/${recipe.id}/cooked`
    const times_cooked = recipe.personal.times_cooked + (cooked ? 1 : -1)
    return note(recipe, { times_cooked, last_cooked_on: cooked ? day : null }, () =>
      cooked ? api(path, { method: 'POST', body: { date: day } }) : api(`${path}/${day}`, { method: 'DELETE' }),
    )
  }

  return { page, summary, recipe, fetchRecipe, create, update, remove, restore, forget, annotate, setCooked }
})
