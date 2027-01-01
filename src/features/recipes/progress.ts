import { reactive, ref, watch, type Ref } from 'vue'
import type { Recipe } from '@/api/types'
import { read, write } from '@/lib/storage'

/** Cómo va una receta que se está cocinando en este navegador: lo que ya está hecho y para cuántos es. */
interface Saved {
  version: number
  at: number
  factor: number
  done: string[]
}

export interface Progress {
  /** Ingredientes y pasos marcados. */
  done: Set<string>
  /** Por cuánto se multiplican las cantidades. */
  factor: Ref<number>
}

const KEY = 'progress'
/** Pasado este tiempo sin tocarla, la próxima vez se empieza de cero. */
const EXPIRES_MS = 12 * 60 * 60 * 1000
const MAX_RECIPES = 20

function readAll(): Record<string, Saved> {
  try {
    const saved: unknown = JSON.parse(read(KEY) ?? '{}')
    return saved && typeof saved === 'object' ? (saved as Record<string, Saved>) : {}
  } catch {
    return {}
  }
}

export function useProgress(recipe: Ref<Recipe | null>): Progress {
  const done = reactive(new Set<string>())
  const factor = ref(1)

  // Con otra versión de la receta, las líneas ya no son las mismas
  watch(
    () => recipe.value && `${recipe.value.id} ${recipe.value.version}`,
    () => {
      const saved = recipe.value ? readAll()[recipe.value.id] : undefined
      const valid = saved?.version === recipe.value?.version && Date.now() - (saved?.at ?? 0) < EXPIRES_MS
      done.clear()
      if (valid) saved?.done.forEach((id) => done.add(id))
      factor.value = (valid && saved?.factor) || 1
    },
    { immediate: true, flush: 'sync' },
  )

  watch([done, factor], () => {
    if (!recipe.value) return
    const { id, version } = recipe.value
    const recent = Object.entries(readAll())
      .filter(([other]) => other !== id)
      .sort(([, a], [, b]) => b.at - a.at)
      .slice(0, MAX_RECIPES - 1)
    const current = { version, at: Date.now(), factor: factor.value, done: [...done] }
    const empty = done.size === 0 && factor.value === 1
    write(KEY, JSON.stringify(Object.fromEntries(empty ? recent : [[id, current], ...recent])))
  })

  return { done, factor }
}
