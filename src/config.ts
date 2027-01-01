/** Configuración de arranque (/config.js): la misma compilación vale para cualquier servidor. */
const runtime = window.__RECETAS_CONFIG__

if (!runtime?.apiUrl || !runtime.clientId) {
  throw new Error('Falta /config.js con apiUrl y clientId')
}

/**
 * El servidor no responde: hay red pero no se llega a él (lo dice el service worker, src/sw.js) o no hay red.
 * Se mira al abrir la web, antes de ir a recuperar la sesión.
 */
export const serverUnreachable = (): boolean => window.__RECETAS_OFFLINE__ === true || !navigator.onLine

export const config = {
  apiUrl: runtime.apiUrl.replace(/\/$/, ''),
  clientId: runtime.clientId,
  redirectUri: `${window.location.origin}/auth/callback`,
} as const
