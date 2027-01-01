/**
 * Aros irregulares, como dibujados a mano: el logotipo de la primera versión de Coquus (Logo.vue y
 * DistortedCircle), sin su azar. Con la misma semilla sale siempre el mismo dibujo.
 */
export interface RingOptions {
  cx: number
  cy: number
  radius: number
  /** Puntos por los que pasa la curva. */
  vertices?: number
  /** Cuánto se aparta cada punto, en proporción al radio. */
  wobble?: number
}

/** Números entre 0 y 1 que dependen solo del texto (FNV-1a y mulberry32). */
export function seeded(text: string): () => number {
  let state = 0x811c9dc5
  for (const char of text) state = Math.imul(state ^ char.codePointAt(0)!, 0x01000193)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

const round = (value: number) => Math.round(value * 100) / 100

/** Trazado SVG de un aro: una curva cerrada que pasa por puntos algo desplazados de un círculo. */
export function ringPath(random: () => number, { cx, cy, radius, vertices = 7, wobble = 0.08 }: RingOptions): string {
  const points = Array.from({ length: vertices }, (_, index) => {
    const angle = (index / vertices) * 2 * Math.PI
    const distance = radius * (1 + (random() * 2 - 1) * wobble)
    return { x: cx + Math.cos(angle) * distance, y: cy + Math.sin(angle) * distance }
  })
  const at = (index: number) => points[(index + vertices) % vertices]!

  // Catmull-Rom: los puntos de control salen de los vecinos y las uniones quedan suaves
  const curves = points.map((point, index) => {
    const [before, next, after] = [at(index - 1), at(index + 1), at(index + 2)]
    const control = [
      point.x + (next.x - before.x) / 6,
      point.y + (next.y - before.y) / 6,
      next.x - (after.x - point.x) / 6,
      next.y - (after.y - point.y) / 6,
      next.x,
      next.y,
    ]
    return `C${control.map(round).join(' ')}`
  })
  return `M${round(at(0).x)} ${round(at(0).y)}${curves.join('')}Z`
}
