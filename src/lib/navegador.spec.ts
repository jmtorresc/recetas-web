import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { installFocusReturn } from './focusReturn'
import { install, installPrompt, listenForInstall } from './install'
import { returnPath } from './returnPath'

/** Deja que respondan las promesas y los observadores del DOM. */
const settle = () => new Promise((resolve) => setTimeout(resolve))

afterEach(() => (document.body.innerHTML = ''))

describe('la página a la que se vuelve', () => {
  it('es siempre de la web', () => {
    expect(returnPath({ ir: '/recetas?q=ajo' })).toBe('/recetas?q=ajo')
    for (const ir of ['//malo.example', '/\\malo.example', 'https://malo.example', 'javascript:alert(1)', '', null])
      expect(returnPath({ ir }), String(ir)).toBe('/')
    expect(returnPath({ ir: ['/recetas', '/otra'] })).toBe('/')
    expect(returnPath({})).toBe('/')
  })
})

describe('instalar la web', () => {
  it('guarda el aviso del navegador y lo usa una vez', async () => {
    listenForInstall()
    const prompt = vi.fn().mockResolvedValue({ outcome: 'dismissed' })
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(installPrompt.value).toBe(event)

    await Promise.all([install(), install()])
    expect(prompt).toHaveBeenCalledOnce()
    expect(installPrompt.value).toBeNull()
  })

  it('deja de ofrecerse si se instala desde el menú del navegador', () => {
    window.dispatchEvent(new Event('beforeinstallprompt'))
    expect(installPrompt.value).not.toBeNull()
    window.dispatchEvent(new Event('appinstalled'))
    expect(installPrompt.value).toBeNull()
  })
})

describe('el foco al cerrar un diálogo', () => {
  /** Un botón y una capa de Vuetify abierta, con el foco dentro. */
  function open() {
    document.body.innerHTML =
      '<button id="abrir"></button><div class="v-overlay v-overlay--active"><button id="dentro"></button></div>'
    const [opener, inside] = [...document.querySelectorAll('button')] as [HTMLButtonElement, HTMLButtonElement]
    const stop = installFocusReturn()
    opener.focus()
    inside.focus()
    return { opener, layer: document.querySelector('.v-overlay')!, stop }
  }

  it('vuelve a quien lo abrió', async () => {
    const { opener, layer, stop } = open()
    layer.remove()
    await settle()
    expect(document.activeElement).toBe(opener)
    stop()
  })

  it('no se lo quita a quien lo tenga ya en otro sitio', async () => {
    const { layer, stop } = open()
    const other = document.body.appendChild(document.createElement('input'))
    other.focus()
    layer.remove()
    await settle()
    expect(document.activeElement).toBe(other)
    stop()
  })
})

describe('la pantalla encendida', () => {
  /** Un navegador que deja la pantalla encendida, y cuántas veces lo ha hecho. */
  async function browser() {
    const locks: { released: boolean; release: () => Promise<void> }[] = []
    const request = vi.fn(() => {
      const lock = { released: false, release: () => Promise.resolve(void (lock.released = true)) }
      locks.push(lock)
      return Promise.resolve(lock)
    })
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    vi.resetModules()
    const { useWakeLock } = await import('./wakeLock')
    return { locks, request, useWakeLock }
  }

  it('se pide al empezar, se vuelve a pedir al regresar a la pestaña y se suelta al salir', async () => {
    const { locks, request, useWakeLock } = await browser()
    const active = ref(true)
    const scope = effectScope()
    scope.run(() => useWakeLock(active))
    await settle()
    expect(request).toHaveBeenCalledTimes(1)

    // Al cambiar de pestaña lo suelta el navegador
    locks[0]!.released = true
    document.dispatchEvent(new Event('visibilitychange'))
    await settle()
    expect(request).toHaveBeenCalledTimes(2)

    active.value = false
    await nextTick()
    await settle()
    expect(locks[1]!.released).toBe(true)
    scope.stop()
  })

  it('si el navegador no quiere, se sigue sin ello', async () => {
    const { request, useWakeLock } = await browser()
    request.mockRejectedValueOnce(new Error('batería baja'))
    const scope = effectScope()
    expect(() => scope.run(() => useWakeLock(ref(true)))).not.toThrow()
    await settle()
    scope.stop()
  })
})
