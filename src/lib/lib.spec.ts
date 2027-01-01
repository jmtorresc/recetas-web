import { describe, expect, it } from 'vitest'
import { duration } from './duration'
import { ringPath, seeded } from './rings'

describe('aros de las portadas', () => {
  const draw = (seed: string) => ringPath(seeded(seed), { cx: 50, cy: 50, radius: 40 })

  it('la misma receta tiene siempre el mismo dibujo, y otra, otro', () => {
    expect(draw('a')).toBe(draw('a'))
    expect(draw('a')).not.toBe(draw('b'))
  })

  it('es una curva cerrada alrededor del centro', () => {
    const path = draw('01a2a400-0000-7000-8000-00000000a001')
    expect(path).toMatch(/^M[-\d. ]+(C[-\d. ]+){7}Z$/)
    const [x, y] = path.slice(1).split('C')[0]!.split(' ').map(Number) as [number, number]
    expect(Math.hypot(x - 50, y - 50)).toBeGreaterThan(36)
    expect(Math.hypot(x - 50, y - 50)).toBeLessThan(44)
  })
})

describe('duraciones', () => {
  it('elige el texto según haya horas, minutos o las dos cosas', () => {
    expect(duration(45)).toEqual({ key: 'recipes.minutes', values: { h: 0, m: 45 } })
    expect(duration(120)).toEqual({ key: 'recipes.hours', values: { h: 2, m: 0 } })
    expect(duration(80)).toEqual({ key: 'recipes.hoursMinutes', values: { h: 1, m: 20 } })
  })
})
