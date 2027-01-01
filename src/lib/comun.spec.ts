import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import { ApiError } from '@/api/error'
import { i18n } from '@/plugins/i18n'
import { useUiStore } from '@/stores/ui'
import { useFormErrors } from './useFormErrors'

beforeEach(() => setActivePinia(createPinia()))

/** Un composable necesita un componente donde vivir. */
function form() {
  let result!: ReturnType<typeof useFormErrors>
  const Host = defineComponent({ setup: () => ((result = useFormErrors()), () => null) })
  mount(Host, { global: { plugins: [i18n] } })
  return result
}

describe('errores de un formulario', () => {
  it('pone los de validación en su campo y los quita al volver a enviar', async () => {
    const { errorsOf, saving, submit } = form()
    const invalid = new ApiError(422, 'validation_failed', 'Revisa los datos', { 'ingredients.0.text': ['Falta'] })
    await expect(submit(() => Promise.reject(invalid))).resolves.toBe(false)
    expect(errorsOf('ingredients.0.text')).toEqual(['Falta'])
    expect(errorsOf('title')).toEqual([])
    expect(saving.value).toBe(false)
    expect(useUiStore().toasts).toEqual([])

    await expect(submit(() => Promise.resolve())).resolves.toBe(true)
    expect(errorsOf('ingredients.0.text')).toEqual([])
  })

  it('enseña los demás como aviso', async () => {
    const { submit } = form()
    await submit(() => Promise.reject(new ApiError(409, 'conflict', 'Alguien la ha cambiado')))
    expect(useUiStore().toasts).toEqual([{ text: 'Alguien la ha cambiado', color: 'error' }])
  })

  it('no envía dos veces lo mismo', async () => {
    const { submit } = form()
    let finish!: () => void
    const send = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const first = submit(send)
    await expect(submit(send)).resolves.toBe(false)
    finish()
    await expect(first).resolves.toBe(true)
    expect(send).toHaveBeenCalledOnce()
  })
})

describe('confirmación', () => {
  it('devuelve lo que se elige, y otra pregunta anula la anterior', async () => {
    const ui = useUiStore()
    const first = ui.confirm({ title: '¿Borrar?', confirmLabel: 'Borrar', destructive: true })
    const second = ui.confirm({ title: '¿Salir?', confirmLabel: 'Salir' })
    await expect(first).resolves.toBe(false)
    expect(ui.confirmation?.title).toBe('¿Salir?')
    ui.resolveConfirmation(true)
    await expect(second).resolves.toBe(true)
    expect(ui.confirmation).toBeNull()
  })
})
