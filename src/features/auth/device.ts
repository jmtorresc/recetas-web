import { randomString } from './pkce'

const DEVICE_KEY = 'recetas.device'

/**
 * Identificador al azar de este navegador. No es un token ni da acceso: la API lo usa para que
 * recargar no cuente como otra sesión. Sin almacenamiento, cada inicio de sesión es una nueva.
 */
export function deviceKey(): string {
  try {
    const saved = localStorage.getItem(DEVICE_KEY)
    if (saved && /^[A-Za-z0-9_-]{32,128}$/.test(saved)) return saved
    const created = randomString(32)
    localStorage.setItem(DEVICE_KEY, created)
    return created
  } catch {
    return randomString(32)
  }
}

const BROWSERS: [RegExp, string][] = [
  [/Firefox\//, 'Firefox'],
  [/Edg\//, 'Edge'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
]
const SYSTEMS: [RegExp, string][] = [
  [/Android/, 'Android'],
  [/iPhone|iPad/, 'iOS'],
  [/Mac OS/, 'macOS'],
  [/Windows/, 'Windows'],
  [/Linux/, 'Linux'],
]

/** Nombre de la sesión («Firefox en Linux»), el que se ve en las sesiones abiertas de la cuenta. */
export function deviceName(userAgent: string): string {
  const find = (options: [RegExp, string][]) => options.find(([pattern]) => pattern.test(userAgent))?.[1]
  const system = find(SYSTEMS)
  const browser = find(BROWSERS) ?? 'Navegador'
  return system ? `${browser} en ${system}` : browser
}
