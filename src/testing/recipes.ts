import type { Category, Photo, Recipe } from '@/api/types'

const text = (value: string, position: number) => ({ id: `${value}-${position}`, position, text: value })

/** Una receta con lo mínimo y lo que diga la prueba. */
export function fakeRecipe(
  id: string,
  more: Partial<Recipe> & { lines?: string[]; method?: string[]; favorite?: boolean } = {},
): Recipe {
  const { lines = [], method = [], favorite = false, ...rest } = more
  return {
    ...{ id, title: id, description: null, category: null, cover: null, images: [], tags: [], version: 1 },
    ...{ average_rating: null, ratings_count: 0, can_edit: true },
    ...{ created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z' },
    personal: { is_favorite: favorite, rating: null, notes: null, last_cooked_on: null, times_cooked: 0 },
    ingredients: lines.map(text),
    steps: method.map(text),
    ...rest,
  } as unknown as Recipe
}

export const fakeCategory = (slug: string, position: number): Category => ({
  ...{ id: slug, slug, name: slug, description: null, icon: null, position },
})

export const fakePhoto = (id: string): Photo => ({
  ...{ id, alt: null, width: 1600, height: 1200 },
  urls: { small: `http://api.test/img/${id}/small`, medium: `http://api.test/img/${id}/medium`, large: 'x' },
})
