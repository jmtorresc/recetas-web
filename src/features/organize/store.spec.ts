import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/api/error'
import { api } from '@/api/http'
import { keepRecipe, savedRecipe } from '@/api/saved'
import type { Category, Source, Tag } from '@/api/types'
import { useCatalogStore } from '@/stores/catalog'
import { FakeCaches } from '@/testing/caches'
import { fakeCategory, fakeRecipe } from '@/testing/recipes'
import { useOrganizeStore } from './store'

vi.mock('@/api/http', () => ({ api: vi.fn() }))
const request = vi.mocked(api)
/** Lo que se ha enviado: el método, la ruta y el cuerpo. */
const sent = () =>
  request.mock.calls.flatMap(([path, options]) =>
    options?.method ? [`${options.method} ${path} ${JSON.stringify(options.body ?? null)}`] : [],
  )

const tag = (id: string, name = id, recipes_count = 1): Tag => ({ id, name, slug: name.toLowerCase(), recipes_count })
const names = (entries: { name: string }[] | null) => entries?.map(({ name }) => name).join(' ')

beforeEach(() => {
  vi.stubGlobal('caches', new FakeCaches())
  setActivePinia(createPinia())
  // Contesta con lo que se le envía, como la API
  request.mockReset().mockImplementation((path, options) => {
    if (options?.method === 'DELETE') return Promise.resolve(undefined)
    const id = path.split('/')[2] ?? 'nueva'
    return Promise.resolve({ data: { id, ...(options?.body as object) } })
  })
})

describe('las etiquetas y las fuentes', () => {
  it('una nueva se pone en su sitio por orden alfabético', async () => {
    const catalog = useCatalogStore()
    catalog.tags.data = [tag('a', 'Aperitivo'), tag('z', 'Zumos')]
    await expect(useOrganizeStore().add('tags', { name: 'Ágape' })).resolves.toMatchObject({ id: 'nueva' })
    expect(sent()).toEqual(['POST /tags {"name":"Ágape"}'])
    expect(names(catalog.tags.data)).toBe('Ágape Aperitivo Zumos')
    expect(catalog.tags.data[0]?.recipes_count).toBe(0)
  })

  it('al cambiar una, o quitarla, cambia también en las recetas guardadas', async () => {
    const source = { id: 's', type: 'web', name: 'Una web', url: null, description: null } as Source
    await keepRecipe(fakeRecipe('r1', { tags: [tag('h', 'Horno'), tag('v', 'Verano')], source }))
    await keepRecipe(fakeRecipe('r2', { tags: [tag('v', 'Verano')] }))
    const catalog = useCatalogStore()
    const organize = useOrganizeStore()
    catalog.tags.data = [tag('h', 'Horno', 7), tag('v', 'Verano')]
    catalog.sources.data = [source]

    await organize.change('tags', 'h', { name: 'Zócalo' })
    // Sigue sabiéndose cuántas la llevan, aunque la respuesta no lo diga
    expect(catalog.tags.data.map((item) => `${item.name} ${item.recipes_count}`)).toEqual(['Verano 1', 'Zócalo 7'])
    expect(names((await savedRecipe('r1'))!.tags)).toBe('Zócalo Verano')

    await organize.remove('tags', 'v')
    expect(names(catalog.tags.data)).toBe('Zócalo')
    expect(names((await savedRecipe('r1'))!.tags)).toBe('Zócalo')
    expect((await savedRecipe('r2'))!.tags).toEqual([])

    await organize.remove('sources', 's')
    expect((await savedRecipe('r1'))!.source).toBeNull()
    expect((await savedRecipe('r1'))!.title).toBe('r1')
  })

  it('si algo falla, todo sigue como estaba y la lista se vuelve a pedir', async () => {
    const catalog = useCatalogStore()
    catalog.tags.data = [tag('a')]
    request.mockRejectedValueOnce(new ApiError(404, 'not_found', 'Ya no existe'))
    request.mockResolvedValueOnce({ data: [tag('b')] })
    await expect(useOrganizeStore().change('tags', 'a', { name: 'c' })).rejects.toThrow('Ya no existe')
    await vi.waitFor(() => expect(names(catalog.tags.data)).toBe('b'))
  })
})

describe('las categorías', () => {
  const start = (...ids: string[]): Category[] => ids.map((id, index) => fakeCategory(id, index + 1))

  it('una nueva va detrás de las demás', async () => {
    const catalog = useCatalogStore()
    catalog.categories.data = [fakeCategory('z', 1), fakeCategory('m', 8)]
    await useOrganizeStore().add('categories', { name: 'a', icon: 'meat' })
    expect(sent()).toEqual(['POST /categories {"name":"a","icon":"meat","position":9}'])
    expect(names(catalog.categories.data)).toBe('z m a')
  })

  it('al ordenarlas se ve al momento, y solo se envían las que cambian de sitio', async () => {
    await keepRecipe(fakeRecipe('r', { category: fakeCategory('c', 3) }))
    const catalog = useCatalogStore()
    catalog.categories.data = start('a', 'b', 'c', 'd')
    const done = useOrganizeStore().reorder(['c', 'a', 'b', 'd'])
    expect(names(catalog.categories.data)).toBe('c a b d')
    await done
    expect(sent()).toEqual([
      'PATCH /categories/c {"position":1}',
      'PATCH /categories/a {"position":2}',
      'PATCH /categories/b {"position":3}',
    ])
    expect((await savedRecipe('r'))!.category?.position).toBe(1)
  })

  it('varios cambios de orden seguidos se guardan en orden y queda el último', async () => {
    const catalog = useCatalogStore()
    const organize = useOrganizeStore()
    catalog.categories.data = start('a', 'b', 'c')
    const server = new Map(catalog.categories.data.map(({ id, position }) => [id, position]))
    request.mockImplementation((path, options) => {
      server.set(path.split('/')[2]!, (options!.body as { position: number }).position)
      return Promise.resolve({ data: {} })
    })
    await Promise.all([organize.reorder(['a', 'c', 'b']), organize.reorder(['c', 'a', 'b'])])
    expect(names(catalog.categories.data)).toBe('c a b')
    expect([...server].sort((a, b) => a[1] - b[1]).map(([id]) => id)).toEqual(['c', 'a', 'b'])
  })

  it('si no se pueden guardar todas, se ve lo que ha quedado, y se puede seguir', async () => {
    const catalog = useCatalogStore()
    const organize = useOrganizeStore()
    catalog.categories.data = start('a', 'b', 'c')
    const offline = new ApiError(0, 'offline', '')
    request.mockRejectedValueOnce(offline).mockRejectedValueOnce(offline)
    await expect(organize.reorder(['b', 'a', 'c'])).rejects.toBe(offline)
    expect(names(catalog.categories.data)).toBe('a b c')
    await organize.reorder(['b', 'a', 'c'])
    expect(names(catalog.categories.data)).toBe('b a c')
  })
})
