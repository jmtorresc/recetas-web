import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useConnectionStore } from './connection'

const fetchMock = vi.fn<typeof fetch>()
const answer = (status: number) => Promise.resolve(new Response(null, { status }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset().mockRejectedValue(new TypeError('Failed to fetch'))
  setActivePinia(createPinia())
})
afterEach(() => {
  // Deja de preguntar
  useConnectionStore().report(true)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('la conexión', () => {
  it('mientras no se llega al servidor pregunta cada poco, y para en cuanto contesta', async () => {
    const connection = useConnectionStore()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(connection.offline).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()

    connection.report(false)
    await vi.advanceTimersByTimeAsync(6500)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.lastCall![0]).toBe('http://api.test/api/v1/config')
    expect(connection.offline).toBe(true)

    // Un 502 es del que está delante: detrás no hay nadie. Un 401 ya es del servidor
    fetchMock.mockImplementationOnce(() => answer(502)).mockImplementationOnce(() => answer(401))
    await vi.advanceTimersByTimeAsync(3000)
    expect(connection.offline).toBe(true)
    await vi.advanceTimersByTimeAsync(3000)
    expect(connection.offline).toBe(false)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(4)
  })

  it('que el navegador diga que hay red no basta: se comprueba', async () => {
    const connection = useConnectionStore()
    window.dispatchEvent(new Event('offline'))
    expect(connection.offline).toBe(true)
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(connection.offline).toBe(true)

    fetchMock.mockImplementation(() => answer(200))
    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(connection.offline).toBe(false)
  })
})
