import { beforeEach, describe, expect, it, vi } from 'vitest'
import { keepRecipe } from '@/api/saved'
import { FakeCaches } from '@/testing/caches'
import { fakeCategory, fakeRecipe } from '@/testing/recipes'
import type { RecipeFilters } from './filters'
import { pageOf, savedCategories, savedTags } from './offline'
import { highlight, scorer, searchable } from './search'

const score = (text: string, title: string, ingredients = '', rest = '') =>
  scorer(text)!(searchable(title, ingredients, rest))
const matches = (text: string, title: string) => score(text, title) !== null

/** Con los casos de las otras aplicaciones (Desktop/core/src/search.rs y SearchTest.kt en Android). */
describe('el buscador', () => {
  it('encuentra todas las palabras sin mirar tildes ni plurales', () => {
    expect(matches('LIMON', 'Bizcocho de limón') && matches('limones', 'Bizcocho de limón')).toBe(true)
    expect(matches('limón bizcocho', 'Bizcocho de limón')).toBe(true)
    expect(matches('limón tarta', 'Bizcocho de limón')).toBe(false)
    for (const [one, other] of [
      ['tomate', 'tomates'],
      ['huevo', 'huevos'],
      ['arroz', 'arroces'],
      ['pan', 'panes'],
      ['asado', 'asada'],
    ] as const) {
      expect(matches(one, other) && matches(other, one), `${one}, ${other}`).toBe(true)
    }
    // «con» no filtra, pero mientras es lo único escrito puede ser el principio de «conejo»
    expect(matches('arroz con leche', 'Arroz de leche') && matches('con', 'Conejo al ajillo')).toBe(true)
    expect(matches('sal', 'Ensalada')).toBe(false)
    expect(matches('pan', 'Empanada')).toBe(false)
    expect(scorer('  ¿?  ')).toBeNull()
  })

  it('el título pesa más, y en los pasos hace falta la palabra entera', () => {
    const [title, ingredient, step] = [
      score('ajo', 'Ajo blanco')!,
      score('ajo', 'Pan', '2 dientes de ajo')!,
      score('ajo', 'Pan', '', 'Pica el ajo.')!,
    ]
    expect(title > ingredient && ingredient > step).toBe(true)
    expect(score('sal', 'Pan', '1 pizca de sal')).toBeGreaterThan(score('sal', 'Pan', 'Salsa de tomate')!)
    expect(score('hor', 'Bollos al horno')).not.toBeNull()
    expect(score('hor', 'Pan', '', 'Calienta el horno.')).toBeNull()
  })
})

describe('el recetario sin conexión', () => {
  const dulces = fakeCategory('dulces', 1)
  const recipes = [
    fakeRecipe('1', { title: 'Tarta', category: dulces, average_rating: 4, ratings_count: 1, lines: ['3 huevos'] }),
    fakeRecipe('2', { title: 'Árbol de Navidad', category: dulces, created_at: '2026-02-01T00:00:00Z' }),
    fakeRecipe('3', { title: 'Huevos rellenos', favorite: true, average_rating: 4, ratings_count: 5 }),
    fakeRecipe('4', { title: 'bacalao', updated_at: '2026-03-01T00:00:00Z' }),
  ]
  const all: RecipeFilters = { q: '', category: '', tag: '', favorite: false, sort: '', page: 1 }
  const ids = (filters: Partial<RecipeFilters>) =>
    pageOf(recipes, { ...all, ...filters })
      .data.map(({ id }) => id)
      .join('')

  it('va en el mismo orden que el de la API', () => {
    expect(ids({})).toBe('2431')
    expect(ids({ sort: '-title' })).toBe('1342')
    expect(ids({ sort: '-average_rating' })).toBe('3124')
    expect(ids({ sort: '-created_at' })).toBe('2134')
    expect(ids({ sort: '-updated_at' })).toBe('4123')
  })

  it('filtra, y al buscar va primero lo que más se parece', () => {
    expect(ids({ category: 'dulces' })).toBe('21')
    expect(ids({ favorite: true })).toBe('3')
    expect(ids({ q: 'huevo' })).toBe('31')
    expect(ids({ q: 'huevo', category: 'dulces' })).toBe('1')
    expect(ids({ q: '¿?' })).toBe('')
  })

  it('una categoría o una etiqueta que ha cambiado de nombre sigue siendo la misma', () => {
    const tag = (slug: string) => [{ id: 't', name: slug, slug }]
    const saved = [
      fakeRecipe('1', { category: dulces, tags: tag('horno') }),
      fakeRecipe('2', { category: { ...dulces, slug: 'postres' }, tags: tag('al-horno') }),
      fakeRecipe('3', { tags: [{ id: 'u', name: 'Verano', slug: 'verano' }] }),
    ]
    const total = (filters: Partial<RecipeFilters>) => pageOf(saved, { ...all, ...filters }).meta.total
    expect([total({ category: 'postres' }), total({ tag: 'al-horno' }), total({ tag: 'verano' })]).toEqual([2, 2, 1])
    expect(total({ category: 'postres', tag: 'verano' })).toBe(0)
    expect(total({ tag: 'no-existe' })).toBe(0)
  })

  it('va por páginas, y una que no existe está vacía', () => {
    const many = Array.from({ length: 30 }, (_, index) => fakeRecipe(String(index)))
    const page = (number: number) => pageOf(many, { ...all, page: number })
    expect(page(1).data).toHaveLength(24)
    expect(page(2)).toMatchObject({ meta: { current_page: 2, last_page: 2, total: 30, from: 25, to: 30 } })
    expect(page(2).data).toHaveLength(6)
    expect(page(3)).toMatchObject({ data: [], meta: { from: null } })
    expect(pageOf([], all).meta).toMatchObject({ last_page: 1, total: 0 })
  })
})

describe('el menú sin conexión', () => {
  beforeEach(() => vi.stubGlobal('caches', new FakeCaches()))

  it('tiene las categorías y las etiquetas de lo guardado, con el último nombre que se les conoce', async () => {
    const tag = (id: string, name: string) => ({ id, name, slug: name.toLowerCase() })
    const salsas = fakeCategory('salsas', 7)
    await keepRecipe(fakeRecipe('1', { category: salsas, tags: [tag('v', 'Verano'), tag('h', 'Horno')] }))
    await keepRecipe(fakeRecipe('2', { category: fakeCategory('dulces', 5), tags: [tag('h', 'Al horno')] }))
    await keepRecipe(fakeRecipe('3', { category: { ...salsas, name: 'Salsas y cremas' } }))
    const shown = (entries: { name: string; recipes_count?: number }[]) =>
      entries.map(({ name, recipes_count }) => `${name} ${recipes_count}`)
    expect(shown(await savedCategories())).toEqual(['dulces 1', 'Salsas y cremas 2'])
    expect(shown(await savedTags())).toEqual(['Al horno 2', 'Verano 1'])
  })
})

describe('lo resaltado', () => {
  const found = (text: string, q: string) =>
    highlight(text, q)
      .filter((piece) => piece.found)
      .map((piece) => piece.text)

  it('son las palabras que casan, enteras y como están escritas', () => {
    expect(found('Bizcocho de limón', 'LIMO')).toEqual(['limón'])
    expect(found('Tomates con arroz', 'tomate con arroces')).toEqual(['Tomates', 'arroz'])
    expect(found('Ensalada', 'sal')).toEqual([])
    expect(
      highlight('Ajo, y más ajo', 'ajo')
        .map((piece) => piece.text)
        .join(''),
    ).toBe('Ajo, y más ajo')
  })
})
