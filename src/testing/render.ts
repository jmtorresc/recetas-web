import { mount, RouterLinkStub, type VueWrapper } from '@vue/test-utils'
import { getActivePinia } from 'pinia'
import type { Component } from 'vue'
import { i18n } from '@/plugins/i18n'
import { vuetify } from '@/plugins/vuetify'

/** Monta un componente como en la web: con Vuetify, los textos y el almacén que tenga puesto la prueba. */
export function render(component: Component, props: Record<string, unknown> = {}): VueWrapper {
  const pinia = getActivePinia()
  return mount(component, {
    props,
    attachTo: document.body,
    global: {
      plugins: pinia ? [i18n, vuetify, pinia] : [i18n, vuetify],
      stubs: { RouterLink: RouterLinkStub },
    },
  })
}

/** Un botón por su nombre, el de su texto o su etiqueta. También los de un diálogo, que está fuera del componente. */
export function button(name: string): HTMLButtonElement {
  const found = [...document.querySelectorAll('button')].find(
    (item) => (item.getAttribute('aria-label') ?? item.textContent.trim()) === name,
  )
  if (!found) throw new Error(`No hay ningún botón «${name}»`)
  return found
}
