import { defineStore } from 'pinia'
import { computed } from 'vue'
import { api } from '@/api/http'
import { createResource, load } from '@/api/resource'
import type { Category, Ingredient, ServerConfig, Source, Tag, Unit } from '@/api/types'
import { savedCategories, savedTags } from '@/features/recipes/offline'

const FIVE_MINUTES = 5 * 60_000

/** Un catálogo entero: son pequeños y no van por páginas. */
function createCatalog<T>(path: string, saved?: () => Promise<T[]>) {
  const resource = createResource<T[]>()
  return {
    resource,
    load: (maxAge = FIVE_MINUTES) => load(resource, async () => (await api<{ data: T[] }>(path)).data, maxAge, saved),
  }
}

/** Lo que casi no cambia y usan varias pantallas: los catálogos y la configuración del servidor. */
export const useCatalogStore = defineStore('catalog', () => {
  const { resource: categories, load: loadCategories } = createCatalog<Category>('/categories', savedCategories)
  const { resource: sources, load: loadSources } = createCatalog<Source>('/sources')
  const { resource: tags, load: loadTags } = createCatalog<Tag>('/tags', savedTags)
  const { resource: units, load: loadUnits } = createCatalog<Unit>('/units')
  const { resource: ingredients, load: loadIngredients } = createCatalog<Ingredient>('/ingredients')
  const server = createResource<ServerConfig>()

  const bySlug = computed(() => new Map(categories.data?.map((category) => [category.slug, category])))
  const tagBySlug = computed(() => new Map(tags.data?.map((tag) => [tag.slug, tag])))

  /** Los que hacen falta para escribir una receta. */
  const loadForEditing = () =>
    Promise.all([loadCategories(), loadSources(), loadTags(), loadUnits(), loadIngredients()])
  const loadServer = () => load(server, async () => (await api<{ data: ServerConfig }>('/config')).data, FIVE_MINUTES)

  /** Ha cambiado alguna receta: puede haber etiquetas nuevas, y cuántas hay de cada cosa ya no es lo que era. */
  function recipesChanged(): void {
    void loadCategories(0)
    void loadTags(0)
    sources.loadedAt = 0
  }

  /** Cualquiera puede añadir ingredientes mientras escribe una receta. */
  async function addIngredient(name: string): Promise<Ingredient> {
    const { data } = await api<{ data: Ingredient }>('/ingredients', { method: 'POST', body: { name } })
    ingredients.data = [...(ingredients.data ?? []), data]
    return data
  }

  return {
    ...{ categories, sources, tags, units, ingredients, server, bySlug, tagBySlug },
    ...{ loadCategories, loadTags, loadSources, loadIngredients, loadServer, loadForEditing },
    ...{ recipesChanged, addIngredient },
  }
})
