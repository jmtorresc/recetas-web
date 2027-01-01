import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeCaches } from '@/testing/caches'
import { fakePhoto, fakeRecipe } from '@/testing/recipes'
import {
  changeRecipe,
  dropAll,
  dropRecipe,
  keepAccount,
  keepRecipe,
  savedAccount,
  savedRecipe,
  savedRecipes,
} from './saved'
import type { Account } from './types'

const fetchMock = vi.fn<typeof fetch>()
let caches: FakeCaches
const photosKept = () => caches.paths().filter((path) => path.startsWith('/copia/fotos/'))

beforeEach(() => {
  caches = new FakeCaches()
  vi.stubGlobal('caches', caches)
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset().mockImplementation(() => Promise.resolve(new Response('foto')))
})

describe('las recetas guardadas', () => {
  it('son de quien las abrió, y sin ninguna no hay nada que abrir', async () => {
    await keepAccount({ id: 'yo', name: 'Ana' } as Account)
    await expect(savedAccount()).resolves.toBeNull()
    await keepRecipe(fakeRecipe('a'))
    await expect(savedAccount()).resolves.toMatchObject({ name: 'Ana' })
  })

  it('se leen como estaban, con sus fotos en un solo tamaño', async () => {
    const recipe = fakeRecipe('a', { title: 'Alioli', images: [fakePhoto('f1'), fakePhoto('f2')] })
    await keepRecipe(recipe)
    await expect(savedRecipe('a')).resolves.toEqual(recipe)
    await expect(savedRecipe('b')).resolves.toBeNull()
    expect(photosKept()).toEqual(['/copia/fotos/f1', '/copia/fotos/f2'])
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'http://api.test/img/f1/medium',
      'http://api.test/img/f2/medium',
    ])
  })

  it('al volver a abrirla no se piden otra vez sus fotos, y se van las que ya no tiene', async () => {
    await keepRecipe(fakeRecipe('a', { images: [fakePhoto('f1'), fakePhoto('f2')] }))
    await keepRecipe(fakeRecipe('a', { images: [fakePhoto('f2'), fakePhoto('f3')] }))
    expect(photosKept()).toEqual(['/copia/fotos/f2', '/copia/fotos/f3'])
    expect(fetchMock).toHaveBeenCalledTimes(3)
    await dropRecipe('a')
    expect(caches.paths()).toEqual([])
  })

  it('una foto que no llega no impide guardar la receta ni las demás', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('sin red')).mockResolvedValueOnce(new Response('', { status: 404 }))
    await keepRecipe(fakeRecipe('a', { images: [fakePhoto('f1'), fakePhoto('f2'), fakePhoto('f3')] }))
    await expect(savedRecipe('a')).resolves.not.toBeNull()
    expect(photosKept()).toEqual(['/copia/fotos/f3'])
  })

  it('dejan sitio las que hace más que no se abren', async () => {
    for (let n = 0; n < 300; n++) await keepRecipe(fakeRecipe(`r${n}`))
    await keepRecipe(fakeRecipe('r0'))
    await keepRecipe(fakeRecipe('nueva'))
    const ids = (await savedRecipes()).map(({ id }) => id)
    expect(ids).toHaveLength(300)
    expect(ids).toEqual(expect.arrayContaining(['r0', 'nueva', 'r2']))
    expect(ids).not.toContain('r1')
  })

  it('siguen a lo que se apunta de ellas, y no se guarda la que no se ha abierto', async () => {
    const recipe = fakeRecipe('a')
    await keepRecipe(recipe)
    const personal = { ...recipe.personal, is_favorite: true }
    await changeRecipe('a', { personal })
    await changeRecipe('b', { personal })
    expect(await savedRecipes()).toEqual([{ ...recipe, personal }])
  })

  it('al acabar la sesión no queda nada, tampoco lo que aún se estaba guardando', async () => {
    let arrive!: (response: Response) => void
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
    await keepAccount({ id: 'yo', name: 'Ana' } as Account)
    const keeping = keepRecipe(fakeRecipe('a', { images: [fakePhoto('f1')] }))
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    await dropAll()
    arrive(new Response('foto'))
    await keeping
    expect(caches.paths()).toEqual([])
    await expect(savedAccount()).resolves.toBeNull()
  })

  it('sin almacenamiento no hay nada guardado, y nada falla', async () => {
    vi.stubGlobal('caches', undefined)
    await keepRecipe(fakeRecipe('a'))
    await expect(savedRecipe('a')).resolves.toBeNull()
    await expect(savedRecipes()).resolves.toEqual([])
    await expect(savedAccount()).resolves.toBeNull()
    await expect(dropAll()).resolves.toBeUndefined()
  })
})
