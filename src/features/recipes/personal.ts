import type { Personal, RecipeSummary } from '@/api/types'
import { useErrorText } from '@/lib/errorText'
import { useUiStore } from '@/stores/ui'
import { useRecipesStore } from './store'

/** Apuntar algo de una receta con un toque: se ve al momento y, si no se puede guardar, vuelve a como estaba y avisa. */
export function usePersonal() {
  const recipes = useRecipesStore()
  const ui = useUiStore()
  const errorText = useErrorText()
  const attempt = (saving: Promise<void>) => saving.catch((error: unknown) => ui.notify(errorText(error), 'error'))

  return {
    annotate: (recipe: RecipeSummary, change: Partial<Pick<Personal, 'is_favorite' | 'rating'>>) =>
      attempt(recipes.annotate(recipe, change)),
    setCooked: (recipe: RecipeSummary, day: string, cooked: boolean) => attempt(recipes.setCooked(recipe, day, cooked)),
  }
}
