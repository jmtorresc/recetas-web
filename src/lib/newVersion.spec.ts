import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newVersion, watchForNewVersion } from './newVersion'

const HOUR = 60 * 60_000
const page = (name: string) => `<script type="module" src="/assets/${name}.js"></script>`
const fetchMock = vi.fn<typeof fetch>()
const publish = (html: string, status = 200) =>
  fetchMock.mockImplementation(() => Promise.resolve(new Response(html, { status })))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock.mockReset())
  newVersion.value = false
  document.head.innerHTML = page('index-aaa')
  watchForNewVersion()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('la versión nueva', () => {
  it('se busca una vez por hora, y se avisa solo si los ficheros son otros', async () => {
    publish(`<!doctype html><head>${page('index-aaa')}</head>`)
    await vi.advanceTimersByTimeAsync(HOUR - 1)
    expect(fetchMock).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(newVersion.value).toBe(false)

    publish(`<!doctype html><head>${page('index-bbb')}</head>`)
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(newVersion.value).toBe(true)
  })

  it('no se confunde con la página de una wifi, con un error ni sin red', async () => {
    publish('<h1>Acepta las condiciones de la wifi</h1>')
    await vi.advanceTimersByTimeAsync(HOUR)
    publish(page('index-bbb'), 502)
    await vi.advanceTimersByTimeAsync(HOUR)
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await vi.advanceTimersByTimeAsync(HOUR)
    expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3)
    expect(newVersion.value).toBe(false)
  })
})
