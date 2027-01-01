import { ref } from 'vue'

/** Hay publicada otra versión de la web que la de esta pestaña. */
export const newVersion = ref(false)

const HOUR = 60 * 60_000

/** Los ficheros que pide una página. Llevan un resumen de su contenido en el nombre: con otra versión, cambian. */
const assetsOf = (html: string): string => (html.match(/\/assets\/[\w.-]+/g) ?? []).sort().join()

/**
 * Una pestaña, o la web instalada, puede pasar días abierta: al volver a ella se mira si hay otra versión, una
 * vez por hora como mucho. Va antes de cargar nada más, que es cuando la página tiene solo sus ficheros.
 */
export function watchForNewVersion(): void {
  const opened = assetsOf(document.head.innerHTML)
  let checkedAt = Date.now()

  async function check(): Promise<void> {
    if (document.hidden || newVersion.value || Date.now() - checkedAt < HOUR) return
    checkedAt = Date.now()
    try {
      const response = await fetch('/', { cache: 'no-store' })
      const published = response.ok ? assetsOf(await response.text()) : ''
      newVersion.value = published !== '' && published !== opened
    } catch {
      // Sin conexión no hay nada que mirar
    }
  }
  document.addEventListener('visibilitychange', () => void check())
  setInterval(() => void check(), HOUR / 6)
}
