import { enableAutoUnmount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { ApiError } from '@/api/error'
import { api } from '@/api/http'
import { button, render } from '@/testing/render'
import EntryDialog from './EntryDialog.vue'
import { sourceIcon } from './sources'

vi.mock('@/api/http', () => ({ api: vi.fn() }))
const request = vi.mocked(api)
const bodies = () => request.mock.calls.flatMap(([, options]) => (options?.body ? [options.body] : []))
const input = (selector: string) => document.querySelector<HTMLInputElement>(`[role=dialog] ${selector}`)!
async function write(field: HTMLInputElement, text: string) {
  field.value = text
  field.dispatchEvent(new Event('input'))
  await nextTick()
}

enableAutoUnmount(afterEach)
beforeEach(() => {
  setActivePinia(createPinia())
  request.mockReset().mockResolvedValue({ data: { id: 'x', name: 'x' } })
})

describe('el diálogo de una entrada', () => {
  it('una categoría nueva lleva un nombre y un icono, y sin nombre no se guarda', async () => {
    render(EntryDialog, { modelValue: true, kind: 'categories' })
    expect(button('Añadir').disabled).toBe(true)
    await write(input('input[type=text]'), '  Panes ')
    input('input[value=sauce]').click()
    await nextTick()
    button('Añadir').click()
    await vi.waitFor(() => expect(bodies()).toEqual([{ name: 'Panes', icon: 'sauce', position: 1 }]))
  })

  it('un icono que la web no conoce se queda como está', async () => {
    const entry = { id: 'c', name: 'Raras', icon: 'de-otra-version', position: 1 }
    const wrapper = render(EntryDialog, { modelValue: true, kind: 'categories', entry })
    expect(input('input:checked')).toBeNull()
    button('Guardar').click()
    await vi.waitFor(() => expect(wrapper.emitted('update:modelValue')).toEqual([[false]]))
    expect(bodies()).toEqual([{ name: 'Raras', icon: 'de-otra-version' }])
  })

  it('una persona no tiene dirección, y una web sí', async () => {
    const entry = { id: 's', type: 'web', name: 'example.org', url: 'https://example.org' }
    render(EntryDialog, { modelValue: true, kind: 'sources', entry })
    expect(input('input[type=url]').value).toBe('https://example.org')
    button('Persona').click()
    await nextTick()
    expect(input('input[type=url]')).toBeNull()
    button('Guardar').click()
    await vi.waitFor(() => expect(bodies()).toEqual([{ name: 'example.org', type: 'person', url: null }]))
  })

  it('un error queda junto al campo, y no sigue ahí al abrirlo otra vez', async () => {
    const wrapper = render(EntryDialog, { modelValue: true, kind: 'tags' })
    request.mockRejectedValueOnce(
      new ApiError(422, 'validation_failed', 'Ya existe', { name: ['Ya existe con ese nombre.'] }),
    )
    await write(input('input'), 'horno')
    button('Añadir').click()
    const shown = () => document.querySelector('[role=dialog]')?.textContent
    await vi.waitFor(() => expect(shown()).toContain('Ya existe con ese nombre.'))
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()

    await wrapper.setProps({ modelValue: false })
    await wrapper.setProps({ modelValue: true })
    expect(shown()).not.toContain('Ya existe con ese nombre.')
    expect(input('input').value).toBe('')
  })
})

it('un tipo de fuente desconocido tiene el icono de los demás', () => {
  expect(sourceIcon('podcast')).toBe(sourceIcon('other'))
})
