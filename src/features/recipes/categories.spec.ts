import { describe, expect, it } from 'vitest'
import { CATEGORY_ICONS, categoryStyle } from './categories'

describe('el dibujo de una categoría', () => {
  it('es el suyo si se conoce, y el de reserva si no', () => {
    const fallback = categoryStyle(null)
    expect(categoryStyle(CATEGORY_ICONS[0])).not.toBe(fallback)
    expect(categoryStyle('no-existe')).toBe(fallback)
  })

  it('no toma por dibujo lo que tiene cualquier objeto', () => {
    const fallback = categoryStyle(null)
    for (const icon of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(categoryStyle(icon)).toBe(fallback)
    }
  })
})
