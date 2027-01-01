import { afterEach, describe, expect, it, vi } from 'vitest'
import { coverOf } from './transitions'

/** Dos tarjetas de la misma receta, como en Inicio cuando es favorita y de las últimas. */
function cards(...tops: number[]): HTMLElement[] {
  document.body.innerHTML = tops.map(() => '<article><div data-cover="a"></div><a href="#">Sopa</a></article>').join('')
  const covers = [...document.querySelectorAll<HTMLElement>('[data-cover]')]
  covers.forEach((cover, index) =>
    vi
      .spyOn(cover, 'getBoundingClientRect')
      .mockReturnValue({ top: tops[index], bottom: tops[index]! + 100 } as DOMRect),
  )
  return covers
}
afterEach(() => (document.body.innerHTML = ''))

describe('la foto que pasa de una pantalla a otra', () => {
  it('es la que se ve', () => {
    const covers = cards(-500, 40)
    expect(coverOf('a')).toBe(covers[1])
    expect(coverOf('b')).toBeUndefined()
  })

  it('es la que se ha pulsado, si hay dos', () => {
    const covers = cards(40, 300)
    expect(coverOf('a')).toBe(covers[0])
    document.querySelectorAll('a')[1]!.focus()
    expect(coverOf('a')).toBe(covers[1])
  })

  it('no es ninguna si no hay a la vista', () => {
    cards(5000)
    expect(coverOf('a')).toBeUndefined()
  })
})
