import { forget, forgetAll, read, write } from '@/lib/storage'
import { uuid7 } from '@/lib/uuid'
import type { RecipeForm } from './form'

/**
 * Lo que se está escribiendo, guardado en este navegador por si la pestaña se cierra: en un móvil no
 * siempre da tiempo a avisar.
 */
interface Draft {
  /** Versión de la receta que se estaba cambiando; 0 si es nueva. */
  version: number
  form: RecipeForm
}

export function readDraft(key: string): Draft | null {
  try {
    const draft = JSON.parse(read(`draft.${key}`) ?? 'null') as Draft | null
    if (!draft || !Array.isArray(draft.form.ingredients) || !Array.isArray(draft.form.steps)) return null
    // Una foto a medio subir se ha quedado en la pestaña que se cerró
    draft.form.photos = (draft.form.photos ?? []).filter((row) => row.image)
    for (const row of [...draft.form.photos, ...draft.form.ingredients, ...draft.form.steps]) row.key = uuid7()
    return draft
  } catch {
    return null
  }
}

export const writeDraft = (key: string, draft: Draft): void => write(`draft.${key}`, JSON.stringify(draft))
export const forgetDraft = (key: string): void => forget(`draft.${key}`)
/** Al cerrar la sesión: son de quien los escribió. */
export const forgetDrafts = (): void => forgetAll('draft.')
