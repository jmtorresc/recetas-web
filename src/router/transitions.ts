import { nextTick } from 'vue'
import type { RouteLocationNormalized, Router } from 'vue-router'

/** Inicio y el recetario son la misma pantalla, que ya tiene su propia animación. */
const isBrowser = ({ name }: RouteLocationNormalized) => name === 'home' || name === 'recipes'

/** La receta a la que se va o de la que se viene: su foto pasa de una pantalla a la otra. */
function recipeOf(...routes: RouteLocationNormalized[]): string | undefined {
  const id = routes.find((route) => route.name === 'recipe')?.params.id
  return typeof id === 'string' ? id : undefined
}

/** La foto de esa receta que está a la vista. Puede haber dos: en Inicio, la que se acaba de pulsar. */
export function coverOf(id: string): HTMLElement | undefined {
  const seen = [...document.querySelectorAll<HTMLElement>('[data-cover]')].filter((element) => {
    const { top, bottom } = element.getBoundingClientRect()
    return element.dataset.cover === id && bottom > 0 && top < window.innerHeight
  })
  return seen.find((element) => element.parentElement?.contains(document.activeElement)) ?? seen[0]
}

function changesScreen(to: RouteLocationNormalized, from: RouteLocationNormalized): boolean {
  if (!from.matched.length || to.meta.public || from.meta.public) return false
  return to.path !== from.path && !(isBrowser(to) && isBrowser(from))
}

/**
 * Al cambiar de pantalla, una se funde en la otra y la foto de la receta crece desde su tarjeta, o vuelve a
 * ella. Es la View Transitions API: donde no está, o si se ha pedido menos movimiento, se cambia sin más.
 */
export function installTransitions(router: Router): void {
  if (!('startViewTransition' in document)) return
  const stillness = window.matchMedia('(prefers-reduced-motion: reduce)')
  let settle: (() => void) | undefined
  /** El navegador ya ha animado el gesto de volver (iOS): otra animación encima se vería doble. */
  let animated = false
  window.addEventListener('popstate', (event) => (animated = event.hasUAVisualTransition), { capture: true })

  router.beforeResolve((to, from) => {
    if (stillness.matches || animated || !changesScreen(to, from)) return
    const id = recipeOf(to, from)
    const covers = new Set<HTMLElement>()
    const mark = () => {
      const cover = id === undefined ? undefined : coverOf(id)
      if (cover) covers.add(cover).forEach((element) => (element.style.viewTransitionName = 'recipe-cover'))
    }

    return new Promise<void>((resolve) => {
      mark()
      const transition = document.startViewTransition(async () => {
        const settled = new Promise<void>((done) => (settle = done))
        resolve()
        await settled
        // El router pone el desplazamiento guardado después de pintar. Aquí no hay fotogramas que esperar
        await nextTick()
        await new Promise((done) => setTimeout(done))
        mark()
      })
      // Se interrumpe si se vuelve a navegar o si la pestaña no se ve
      transition.ready.catch(() => undefined)
      void transition.finished.finally(() => covers.forEach((element) => (element.style.viewTransitionName = '')))
    })
  })
  const end = () => {
    animated = false
    settle?.()
  }
  router.afterEach(end)
  router.onError(end)
}
