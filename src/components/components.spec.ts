import { enableAutoUnmount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { ApiError } from '@/api/error'
import { useUiStore } from '@/stores/ui'
import { button, render } from '@/testing/render'
import ConfirmDialog from './ConfirmDialog.vue'
import ErrorState from './ErrorState.vue'

enableAutoUnmount(afterEach)
beforeEach(() => setActivePinia(createPinia()))

describe('una petición que falla', () => {
  it('sin red dice que no se llega al servidor, y deja reintentar', async () => {
    const wrapper = render(ErrorState, { error: new ApiError(0, 'offline', '') })
    expect(wrapper.text()).toContain('No se puede llegar al servidor')
    expect(wrapper.attributes('role')).toBe('alert')
    button('Reintentar').click()
    await nextTick()
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })

  it('enseña el mensaje de la API, cuánto hay que esperar o, a falta de más, uno propio', () => {
    const shown = (error: ApiError) => render(ErrorState, { error }).text()
    expect(shown(new ApiError(403, 'forbidden', 'No puedes cambiar esta receta.'))).toContain(
      'No puedes cambiar esta receta.',
    )
    expect(shown(new ApiError(429, 'too_many_requests', 'Demasiadas', {}, 30))).toContain('30')
    expect(shown(new ApiError(500, 'algo_nuevo', ''))).not.toContain('algo_nuevo')
  })
})

describe('la confirmación', () => {
  it('avisa con el color de lo que se pierde y devuelve lo que se elige', async () => {
    const ui = useUiStore()
    render(ConfirmDialog)
    const answer = ui.confirm({ title: '¿Borrar la receta?', confirmLabel: 'Borrar', destructive: true })
    await nextTick()
    expect(document.querySelector('[role="alertdialog"]')?.getAttribute('aria-label')).toBe('¿Borrar la receta?')
    expect(button('Borrar').className).toContain('bg-error')
    button('Borrar').click()
    await expect(answer).resolves.toBe(true)

    const other = ui.confirm({ title: '¿Salir?', confirmLabel: 'Salir' })
    await nextTick()
    expect(button('Salir').className).not.toContain('bg-error')
    button('Cancelar').click()
    await expect(other).resolves.toBe(false)
  })
})
