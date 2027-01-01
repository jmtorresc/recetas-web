import { onScopeDispose, watch, type Ref } from 'vue'

export const canKeepAwake = 'wakeLock' in navigator

/**
 * Mantiene la pantalla encendida mientras `active` sea cierto. El navegador lo suelta al cambiar de
 * pestaña, así que se vuelve a pedir al regresar. Puede negarse (batería baja): se sigue sin ello.
 */
export function useWakeLock(active: Ref<boolean>): void {
  if (!canKeepAwake) return
  let lock: WakeLockSentinel | null = null

  async function update(): Promise<void> {
    if (!active.value) {
      await lock?.release()
      lock = null
    } else if (document.visibilityState === 'visible' && (!lock || lock.released)) {
      lock = await navigator.wakeLock.request('screen').catch(() => null)
      // Se ha cerrado mientras se pedía
      if (!active.value) await update()
    }
  }

  const refresh = () => void update()
  watch(active, refresh, { immediate: true })
  document.addEventListener('visibilitychange', refresh)
  onScopeDispose(() => {
    document.removeEventListener('visibilitychange', refresh)
    void lock?.release()
  })
}
