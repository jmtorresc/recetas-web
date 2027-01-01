import { ref } from 'vue'
import { ApiError } from '@/api/error'
import { useUiStore } from '@/stores/ui'
import { useErrorText } from './errorText'

/**
 * Envío de un formulario con el trato común de los errores: los de validación quedan junto a cada
 * campo y el resto sale como aviso.
 *
 *   const { saving, errorsOf, submit } = useFormErrors()
 *   <v-text-field v-model="title" :error-messages="errorsOf('title')" />
 *   if (await submit(() => api('/recipes', { method: 'POST', body }))) …
 */
export function useFormErrors() {
  const ui = useUiStore()
  const errorText = useErrorText()
  const errors = ref<Record<string, string[]>>({})
  const saving = ref(false)

  /** Mensajes de un campo, por su ruta en la petición (`ingredients.0.text`). */
  const errorsOf = (field: string): string[] => errors.value[field] ?? []

  const clear = (): void => void (errors.value = {})

  /** Devuelve si ha ido bien. */
  async function submit(send: () => Promise<unknown>): Promise<boolean> {
    if (saving.value) return false
    saving.value = true
    clear()
    try {
      await send()
      return true
    } catch (error) {
      if (error instanceof ApiError && Object.keys(error.errors).length > 0) errors.value = error.errors
      else ui.notify(errorText(error), 'error')
      return false
    } finally {
      saving.value = false
    }
  }

  return { saving, errorsOf, clear, submit }
}
