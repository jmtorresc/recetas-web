import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './error'
import { api, apiUrl, configureHttp, upload } from './http'

vi.mock('@/config', () => ({ config: { apiUrl: 'https://api.example.org' } }))

const fetchMock = vi.fn<typeof fetch>()
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers })
const sent = (call: number) => new Headers(fetchMock.mock.calls[call]![1]!.headers)

let token = 'primero'
const onUnauthorized = vi.fn(() => Promise.resolve(true))
const onReached = vi.fn()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  token = 'primero'
  configureHttp({ getToken: () => Promise.resolve(token), onUnauthorized, locale: () => 'en', onReached })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('apiUrl', () => {
  it('no deja que un parámetro cambie la ruta ni añada otros', () => {
    for (const id of ['../me/devices', 'x?page=2', 'x#', '..', '%2e%2e', '']) {
      expect(() => apiUrl(`/recipes/${id}/x`), id).toThrow(ApiError)
    }
  })

  it('pone la consulta aparte y sin los valores vacíos', () => {
    const url = apiUrl('/recipes', { q: 'tarta & nata', page: 2, category: '', sort: undefined })
    expect(url.href).toBe('https://api.example.org/api/v1/recipes?q=tarta+%26+nata&page=2')
  })
})

describe('api', () => {
  it('manda el token y el idioma, sin cookies', async () => {
    fetchMock.mockResolvedValue(json({ data: [] }))
    await expect(api('/recipes')).resolves.toEqual({ data: [] })
    expect(sent(0).get('Authorization')).toBe('Bearer primero')
    expect(sent(0).get('Accept-Language')).toBe('en')
    expect(fetchMock.mock.calls[0]![1]!.credentials).toBe('omit')
  })

  it('ante un 401 renueva el token y repite una sola vez', async () => {
    onUnauthorized.mockImplementation(() => {
      token = 'segundo'
      return Promise.resolve(true)
    })
    fetchMock.mockResolvedValueOnce(json({}, 401)).mockResolvedValueOnce(json({ data: 1 }))
    await expect(api('/me')).resolves.toEqual({ data: 1 })
    expect(sent(1).get('Authorization')).toBe('Bearer segundo')

    fetchMock.mockImplementation(() => Promise.resolve(json({ code: 'session_closed', detail: 'Cerrada' }, 401)))
    await expect(api('/me')).rejects.toMatchObject({ status: 401, code: 'session_closed' })
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('convierte los errores de la API, con sus campos y la espera', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ code: 'validation_failed', detail: 'Falta el título', errors: { title: ['Obligatorio'] } }, 422),
    )
    await expect(api('/recipes', { method: 'POST', body: {} })).rejects.toMatchObject({
      code: 'validation_failed',
      message: 'Falta el título',
      errors: { title: ['Obligatorio'] },
    })

    fetchMock.mockResolvedValueOnce(new Response('<html>', { status: 502, headers: { 'Retry-After': '7' } }))
    await expect(api('/recipes')).rejects.toMatchObject({ status: 502, code: 'unknown', retryAfter: 7 })
  })

  it('distingue la falta de red de una petición cancelada', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(api('/recipes')).rejects.toMatchObject({ status: 0, offline: true })
    expect(onReached.mock.calls).toEqual([[false]])

    const abort = new AbortController()
    abort.abort()
    fetchMock.mockRejectedValueOnce(new DOMException('cancelada', 'AbortError'))
    await expect(api('/recipes', { signal: abort.signal })).rejects.toThrow('cancelada')
    expect(onReached).toHaveBeenCalledOnce()

    // Un error del servidor es haber llegado a él
    fetchMock.mockResolvedValueOnce(json({}, 500))
    await expect(api('/recipes')).rejects.toMatchObject({ status: 500 })
    expect(onReached).toHaveBeenLastCalledWith(true)
  })

  it('al leer no espera para siempre a una red que no contesta; al guardar, sí', async () => {
    vi.useFakeTimers()
    fetchMock.mockImplementation(
      (_, init) =>
        new Promise((_resolve, reject) =>
          init!.signal!.addEventListener('abort', () => reject(new DOMException('', 'AbortError'))),
        ),
    )
    const reading = vi.fn()
    const writing = vi.fn()
    api('/recipes').catch(reading)
    api('/recipes', { method: 'POST', body: {} }).catch(writing)
    await vi.advanceTimersByTimeAsync(14_000)
    expect(reading).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(reading.mock.lastCall![0]).toMatchObject({ offline: true })
    expect(writing).not.toHaveBeenCalled()
    vi.useRealTimers()
  })

  it('un borrado no tiene cuerpo', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
    await expect(api('/me/devices/current', { method: 'DELETE' })).resolves.toBeUndefined()
  })
})

describe('upload', () => {
  /** Lo justo de un XMLHttpRequest; cada prueba decide cuándo y cómo termina. */
  class FakeRequest extends EventTarget {
    static all: FakeRequest[] = []
    upload = new EventTarget()
    headers = new Headers()
    status = 0
    responseText = ''
    body: FormData | null = null
    aborted = false
    open = vi.fn()
    setRequestHeader = (name: string, value: string) => this.headers.set(name, value)
    getResponseHeader = (name: string) => (name === 'Retry-After' && this.status === 429 ? '9' : null)
    abort = () => (this.aborted = true)
    send(body: FormData) {
      this.body = body
      FakeRequest.all.push(this)
    }
    answer(status: number, body: unknown) {
      Object.assign(this, { status, responseText: JSON.stringify(body) })
      this.dispatchEvent(new Event('load'))
    }
  }
  const file = new File(['foto'], 'foto.jpg', { type: 'image/jpeg' })
  const request = async (index = 0) => {
    await vi.waitFor(() => expect(FakeRequest.all.length).toBeGreaterThan(index))
    return FakeRequest.all[index]!
  }
  beforeEach(() => {
    FakeRequest.all = []
    vi.stubGlobal('XMLHttpRequest', FakeRequest)
  })

  it('manda el fichero con el token y cuenta por dónde va', async () => {
    const progress: number[] = []
    const answer = upload('/images', file, { onProgress: (part) => progress.push(part) })
    const sending = await request()
    expect(sending.open).toHaveBeenCalledWith('POST', new URL('https://api.example.org/api/v1/images'))
    expect(sending.headers.get('Authorization')).toBe('Bearer primero')
    // El navegador pone el suyo, con el separador de las partes
    expect(sending.headers.has('Content-Type')).toBe(false)
    expect((sending.body!.get('file') as File).name).toBe('foto.jpg')

    sending.upload.dispatchEvent(new ProgressEvent('progress', { loaded: 1, total: 4 }))
    sending.answer(201, { data: { id: 'f' } })
    await expect(answer).resolves.toEqual({ data: { id: 'f' } })
    expect(progress).toEqual([0.25])
  })

  it('ante un 401 renueva el token y la manda otra vez', async () => {
    onUnauthorized.mockImplementation(() => {
      token = 'segundo'
      return Promise.resolve(true)
    })
    const answer = upload('/images', file)
    ;(await request()).answer(401, {})
    const second = await request(1)
    expect(second.headers.get('Authorization')).toBe('Bearer segundo')
    second.answer(201, { data: 1 })
    await expect(answer).resolves.toEqual({ data: 1 })
  })

  it('convierte los errores, y distingue la falta de red de haberla cancelado', async () => {
    const refused = upload('/images', file)
    ;(await request()).answer(429, { code: 'too_many_requests' })
    await expect(refused).rejects.toMatchObject({ code: 'too_many_requests', retryAfter: 9 })

    const offline = upload('/images', file)
    ;(await request(1)).dispatchEvent(new Event('error'))
    await expect(offline).rejects.toMatchObject({ offline: true })

    const abort = new AbortController()
    const cancelled = upload('/images', file, { signal: abort.signal })
    const sending = await request(2)
    abort.abort()
    await expect(cancelled).rejects.toMatchObject({ name: 'AbortError' })
    expect(sending.aborted).toBe(true)
    await expect(upload('/images', file, { signal: abort.signal })).rejects.toMatchObject({ name: 'AbortError' })
    expect(FakeRequest.all).toHaveLength(3)
  })
})
