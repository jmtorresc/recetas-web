import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { config, serverUnreachable } from '@/config'

const CHECK_EVERY_MS = 3000

/**
 * Si se llega al servidor. No basta con lo que diga el navegador: una wifi puede no llevar a ninguna parte,
 * así que cuenta lo que pase con cada petición (src/api/http.ts). Mientras no se llega se pregunta cada poco.
 */
export const useConnectionStore = defineStore('connection', () => {
  const offline = ref(serverUnreachable())

  /** Una petición ha llegado al servidor, o no ha podido. */
  function report(reached: boolean): void {
    offline.value = !reached
  }

  /** Pregunta algo que no necesita sesión. Que conteste ya es suficiente. */
  async function check(): Promise<boolean> {
    const response = await fetch(`${config.apiUrl}/api/v1/config`, {
      ...{ method: 'HEAD', cache: 'no-store', credentials: 'omit' },
      signal: AbortSignal.timeout(CHECK_EVERY_MS * 2),
    }).catch(() => null)
    report(response !== null && response.status < 500)
    return !offline.value
  }

  window.addEventListener('offline', () => report(false))
  // Que haya red no quiere decir que ya funcione
  window.addEventListener('online', () => void check())

  watch(
    offline,
    (value, _, onCleanup) => {
      if (!value) return
      let asking = false
      const timer = setInterval(() => {
        if (asking || document.hidden) return
        asking = true
        void check().finally(() => (asking = false))
      }, CHECK_EVERY_MS)
      onCleanup(() => clearInterval(timer))
    },
    { immediate: true, flush: 'sync' },
  )

  return { offline, report, check }
})
