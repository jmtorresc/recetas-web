import { describe, expect, it, vi } from 'vitest'
import { ApiError } from './error'
import { createResource, load, showSaved } from './resource'

describe('load', () => {
  it('pide una sola vez lo que ya se está pidiendo y no repite lo reciente', async () => {
    const resource = createResource<number>()
    const fetcher = vi.fn(() => Promise.resolve(1))
    await Promise.all([load(resource, fetcher), load(resource, fetcher)])
    await load(resource, fetcher, 60_000)
    expect(fetcher).toHaveBeenCalledOnce()
    expect(resource).toMatchObject({ data: 1, loading: false, error: null })

    await load(resource, fetcher)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('si falla conserva lo que había y deja volver a intentarlo', async () => {
    const resource = createResource<number>()
    await load(resource, () => Promise.resolve(1))
    await load(resource, () => Promise.reject(new ApiError(503, 'unavailable', 'En mantenimiento')))
    expect(resource).toMatchObject({ data: 1, loading: false, error: { code: 'unavailable' } })

    await load(resource, () => Promise.resolve(2), 60_000)
    expect(resource).toMatchObject({ data: 2, error: null })
  })

  it('sin conexión enseña lo guardado, y lo sustituye lo que llegue después', async () => {
    const offline = () => Promise.reject(new ApiError(0, 'offline', ''))
    const resource = createResource<number>()
    await load(resource, offline, 0, () => Promise.resolve(7))
    expect(resource).toMatchObject({ data: 7, saved: true, error: { offline: true } })

    // Aunque sea reciente: lo guardado puede ser viejo
    await load(resource, () => Promise.resolve(1), 60_000)
    expect(resource).toMatchObject({ data: 1, saved: false, error: null })

    // Lo que ya se veía no se cambia por lo guardado
    await load(resource, offline, 0, () => Promise.resolve(7))
    expect(resource).toMatchObject({ data: 1, saved: false })
  })

  it('si el servidor sí contesta, lo guardado no tapa su error', async () => {
    const resource = createResource<number>()
    const saved = vi.fn(() => Promise.resolve(7))
    await load(resource, () => Promise.reject(new ApiError(404, 'not_found', '')), 0, saved)
    await showSaved(resource, saved)
    expect(resource).toMatchObject({ data: null, error: { status: 404 } })
  })

  it('no esconde los fallos de programación', async () => {
    const broken = () => Promise.reject(new TypeError('x is undefined'))
    await expect(load(createResource<number>(), broken)).rejects.toThrow(TypeError)
  })
})
