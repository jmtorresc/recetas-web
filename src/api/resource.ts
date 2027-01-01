import { reactive } from 'vue'
import { ApiError } from './error'

/** Datos de una petición con su estado, para las pantallas de carga y de error. */
export interface Resource<T> {
  data: T | null
  loading: boolean
  error: ApiError | null
  /** Cuándo llegaron los datos (ms); 0 si aún no. */
  loadedAt: number
  /** Los datos son los que había guardados en este navegador (src/api/saved.ts), no los del servidor. */
  saved: boolean
}

export function createResource<T>(): Resource<T> {
  return reactive({ data: null, loading: false, error: null, loadedAt: 0, saved: false })
}

/** Peticiones en marcha: pedir dos veces lo mismo espera a la primera. */
const pending = new WeakMap<object, Promise<void>>()

/**
 * Carga un recurso. Lo que ya hubiera sigue a la vista mientras se actualiza, y si falla se conserva.
 * Con `maxAge` (ms) no se vuelve a pedir lo que es más reciente. Sin conexión y sin nada a la vista, sale lo
 * que devuelva `saved`.
 */
export function load<T>(
  resource: Resource<T>,
  fetcher: () => Promise<T>,
  maxAge = 0,
  saved?: () => Promise<T | null>,
): Promise<void> {
  const running = pending.get(resource)
  if (running) return running
  if (resource.data !== null && !resource.error && Date.now() - resource.loadedAt < maxAge) return Promise.resolve()

  resource.loading = true
  const request = fetcher()
    .then((data) => {
      resource.data = data
      resource.error = null
      resource.loadedAt = Date.now()
      resource.saved = false
    })
    .catch(async (error: unknown) => {
      if (!(error instanceof ApiError)) throw error
      if (error.offline && saved) await showSaved(resource, saved)
      resource.error = error
    })
    .finally(() => {
      resource.loading = false
      pending.delete(resource)
    })
  pending.set(resource, request)
  return request
}

/** Pone lo guardado en el navegador si no hay nada a la vista. Lo que llegue después del servidor lo sustituye. */
export async function showSaved<T>(resource: Resource<T>, saved: () => Promise<T | null>): Promise<void> {
  if (resource.data !== null) return
  const data = await saved()
  if (data === null || resource.data !== null || resource.error?.status === 404) return
  resource.data = data
  resource.saved = true
}
