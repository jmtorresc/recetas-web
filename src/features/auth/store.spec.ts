import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deviceName } from './device'
import { FakeCaches } from '@/testing/caches'
import { fakeRecipe } from '@/testing/recipes'
import { keepAccount, keepRecipe, savedAccount } from '@/api/saved'
import type { Account } from '@/api/types'
import { challengeFor } from './pkce'
import { useConnectionStore } from '@/stores/connection'
import { useAuthStore } from './store'

vi.mock('@/config', () => ({
  config: { apiUrl: 'https://api.example.org', clientId: 'web', redirectUri: 'https://web.example.org/auth/callback' },
  serverUnreachable: () => false,
}))

const fetchMock = vi.fn<typeof fetch>()
const tokens = (access: string, expiresIn = 900) =>
  Promise.resolve(Response.json({ access_token: access, refresh_token: `${access}-r`, expires_in: expiresIn }))
const body = (call: number) => fetchMock.mock.calls[call]![1]!.body as URLSearchParams

async function signedIn(expiresIn = 900) {
  sessionStorage.setItem('recetas.oauth.pending', JSON.stringify({ verifier: 'v', state: 's', returnTo: '/recetas' }))
  fetchMock.mockImplementationOnce(() => tokens('uno', expiresIn))
  const auth = useAuthStore()
  expect(await auth.handleCallback(new URLSearchParams({ state: 's', code: 'c' }))).toBe('/recetas')
  return auth
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock)
  setActivePinia(createPinia())
  sessionStorage.clear()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe('sesión', () => {
  it('canjea el código una vez y rechaza un state que no es el suyo', async () => {
    const auth = await signedIn()
    expect(auth.isAuthenticated).toBe(true)
    expect(Object.fromEntries(body(0))).toMatchObject({
      grant_type: 'authorization_code',
      code: 'c',
      code_verifier: 'v',
    })
    await expect(auth.handleCallback(new URLSearchParams({ state: 's', code: 'c' }))).rejects.toThrow('stale')

    sessionStorage.setItem('recetas.oauth.pending', JSON.stringify({ verifier: 'v', state: 's', returnTo: '/' }))
    await expect(auth.handleCallback(new URLSearchParams({ state: 'otro', code: 'c' }))).rejects.toThrow('state')
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('renueva una sola vez aunque lo pidan varias peticiones a la vez', async () => {
    const auth = await signedIn()
    fetchMock.mockImplementationOnce(() => tokens('dos'))
    await expect(Promise.all([auth.refresh(), auth.refresh(), auth.refresh()])).resolves.toEqual([true, true, true])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(body(1).get('refresh_token')).toBe('uno-r')
    await expect(auth.getToken()).resolves.toBe('dos')
  })

  it('renueva antes de que caduque', async () => {
    const auth = await signedIn(900)
    fetchMock.mockImplementationOnce(() => tokens('dos'))
    await vi.advanceTimersByTimeAsync(839_000)
    expect(fetchMock).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(2_000)
    await expect(auth.getToken()).resolves.toBe('dos')
  })

  it('un fallo de red no cierra la sesión; un rechazo del servidor, sí', async () => {
    const auth = await signedIn()
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(auth.refresh()).resolves.toBe(false)
    expect(auth.status).toBe('authenticated')

    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }))
    await expect(auth.refresh()).resolves.toBe(false)
    expect(auth.status).toBe('authenticated')

    fetchMock.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    await expect(auth.refresh()).resolves.toBe(false)
    expect(auth.status).toBe('expired')
    await expect(auth.getToken()).resolves.toBeNull()
  })
})

describe('lo que se deja a medias en este navegador', () => {
  const me = (id: string) => () => Promise.resolve(Response.json({ data: { id, name: 'x', email: 'x@example.org' } }))

  it('no pasa a otra cuenta, y sí se conserva para la misma', async () => {
    vi.stubGlobal('caches', new FakeCaches())
    localStorage.clear()
    const auth = await signedIn()
    fetchMock.mockImplementationOnce(me('ana'))
    await auth.loadAccount()
    localStorage.setItem('recetas.draft.new', '{}')

    // La sesión caduca y entra la misma persona
    fetchMock.mockImplementationOnce(me('ana'))
    await auth.loadAccount()
    expect(localStorage.getItem('recetas.draft.new')).toBe('{}')

    fetchMock.mockImplementationOnce(me('luis'))
    await auth.loadAccount()
    expect(localStorage.getItem('recetas.draft.new')).toBeNull()
    expect(localStorage.getItem('recetas.owner')).toBe('luis')
  })
})

describe('lo guardado para leer sin conexión', () => {
  const ana = { id: 'ana', name: 'Ana' } as Account
  const keepSome = () => Promise.all([keepAccount(ana), keepRecipe(fakeRecipe('a'))])
  beforeEach(async () => {
    vi.stubGlobal('caches', new FakeCaches())
    await keepSome()
  })

  it('se abre sin sesión, y entonces no se pregunta nada al servidor', async () => {
    const auth = useAuthStore()
    await expect(auth.openSaved()).resolves.toBe(true)
    expect(auth).toMatchObject({ status: 'offline', account: ana, isAuthenticated: false })
    await expect(auth.getToken()).rejects.toMatchObject({ offline: true })
    await expect(auth.loadAccount()).resolves.toEqual(ana)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('se borra cuando el servidor dice que ya no hay sesión', async () => {
    const auth = await signedIn()
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }))
    await auth.refresh()
    await expect(savedAccount()).resolves.toBeNull()

    await keepSome()
    sessionStorage.setItem('recetas.oauth.pending', JSON.stringify({ verifier: 'v', state: 's', returnTo: '/' }))
    await auth.handleCallback(new URLSearchParams({ state: 's', error: 'login_required' }))
    expect(auth.status).toBe('anonymous')
    await expect(savedAccount()).resolves.toBeNull()
    await expect(auth.openSaved()).resolves.toBe(false)
  })

  it('no se borra si lo que falla es la red, tampoco justo al volver de iniciar sesión', async () => {
    const auth = useAuthStore()
    sessionStorage.setItem('recetas.oauth.pending', JSON.stringify({ verifier: 'v', state: 's', returnTo: '/recetas' }))
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(auth.handleCallback(new URLSearchParams({ state: 's', code: 'c' }))).resolves.toBe('/recetas')
    // El router lo ve como si la web se acabara de abrir sin conexión
    expect(auth.status).toBe('unknown')
    expect(useConnectionStore().offline).toBe(true)
    await expect(auth.openSaved()).resolves.toBe(true)
    useConnectionStore().report(true)
  })
})

describe('PKCE y nombre de la sesión', () => {
  it('calcula el reto S256 del ejemplo de la RFC 7636', async () => {
    vi.useRealTimers()
    await expect(challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).resolves.toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('reconoce el navegador y el sistema', () => {
    expect(deviceName('Mozilla/5.0 (X11; Linux x86_64; rv:140.0) Gecko/20100101 Firefox/140.0')).toBe(
      'Firefox en Linux',
    )
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36 Edg/140.0')).toBe('Edge en Windows')
    expect(deviceName('algo raro')).toBe('Navegador')
  })
})
