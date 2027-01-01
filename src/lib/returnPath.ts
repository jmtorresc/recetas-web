import type { LocationQuery } from 'vue-router'

/** La página que se pidió, en `?ir=`. Solo rutas de la web: «//otro.sitio» es otro servidor. */
export function returnPath({ ir }: LocationQuery): string {
  return typeof ir === 'string' && /^\/(?![/\\])/.test(ir) ? ir : '/'
}
