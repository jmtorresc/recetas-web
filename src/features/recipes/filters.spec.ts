import { describe, expect, it } from 'vitest'
import { fromRoute, toApi, toRoute } from './filters'

describe('filtros del recetario', () => {
  it('van a la dirección y vuelven iguales', () => {
    const filters = {
      q: 'bacalao al pil-pil',
      category: 'pescados',
      tag: 'horno',
      favorite: true,
      sort: '-title' as const,
      page: 3,
    }
    const query = {
      q: 'bacalao al pil-pil',
      categoria: 'pescados',
      etiqueta: 'horno',
      favoritas: '1',
      orden: '-title',
      pagina: '3',
    }
    expect(fromRoute(query)).toEqual(filters)
    expect(toRoute(filters)).toEqual(query)
  })

  it('lo normal no se escribe en la dirección', () => {
    expect(toRoute({ q: '', category: '', tag: '', favorite: false, sort: '', page: 1 })).toEqual({})
  })

  it('una dirección manipulada no llega a la API', () => {
    const filters = fromRoute({
      q: ['  uno ', 'dos'],
      orden: 'user_id',
      pagina: '-4',
      categoria: null,
      favoritas: 'sí',
    })
    expect(filters).toEqual({ q: 'uno', category: '', tag: '', favorite: false, sort: '', page: 1 })
    expect(toApi(filters)).toEqual({ q: 'uno', page: 1, per_page: 24 })
    expect(fromRoute({ pagina: 'NaN', q: 'x'.repeat(500) })).toMatchObject({ page: 1, q: 'x'.repeat(200) })
  })
})
