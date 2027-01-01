import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { ApiError } from '@/api/error'
import { api } from '@/api/http'
import { dropAll, keepAccount, savedAccount } from '@/api/saved'
import { forgetDrafts } from '@/features/recipes/editor/draft'
import { forgetSearches } from '@/features/recipes/suggestions'
import { read, write } from '@/lib/storage'
import type { Account } from '@/api/types'
import { config } from '@/config'
import { i18n } from '@/plugins/i18n'
import { useConnectionStore } from '@/stores/connection'
import { deviceKey, deviceName } from './device'
import { challengeFor, randomString } from './pkce'

/**
 * Sesión OAuth de la web (Api/README.md#oauth):
 *  - Authorization Code + PKCE S256 con el cliente público «web».
 *  - Los tokens viven solo en memoria. Al recargar se pide un código en silencio (prompt=none) con la
 *    sesión que el navegador tiene abierta en el servidor.
 *  - El verificador y el `state` están en sessionStorage solo mientras dura la redirección.
 *  - Las recetas guardadas para leer sin conexión (src/api/saved.ts) duran lo que la sesión: se borran al
 *    cerrarla, cuando el servidor dice que ya no la hay y siempre que pueda entrar otra persona.
 */
interface TokenResponse {
  access_token: string
  refresh_token: string
  expires_in: number
}

interface PendingAuth {
  verifier: string
  state: string
  returnTo: string
}

/** Lo que necesita la web; un token sin permisos no abre nada. */
const SCOPE = 'recipes:read recipes:write account'
const PENDING_KEY = 'recetas.oauth.pending'
const SILENT_KEY = 'recetas.oauth.silent-tried'
const SILENT_RETRY_MS = 30_000
/** Margen con el que se renueva antes de que caduque. */
const RENEW_MARGIN_MS = 60_000

/** El servidor ha rechazado la renovación: la sesión ya no existe. */
class SessionClosed extends Error {}

/** `offline`: sin conexión no se ha podido recuperar la sesión, pero hay recetas suyas guardadas. */
export type AuthStatus = 'unknown' | 'authenticated' | 'offline' | 'anonymous' | 'expired'

export const useAuthStore = defineStore('auth', () => {
  const connection = useConnectionStore()
  const status = ref<AuthStatus>('unknown')
  const account = ref<Account | null>(null)
  const isAuthenticated = computed(() => status.value === 'authenticated')

  let accessToken: string | null = null
  let refreshToken: string | null = null
  let expiresAt = 0
  let refreshing: Promise<boolean> | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  /** Va al servidor a iniciar sesión. Con `silent` no enseña ninguna pantalla (prompt=none). */
  async function login(options: { silent?: boolean; returnTo?: string } = {}): Promise<never> {
    if (!options.silent) {
      sessionStorage.removeItem(SILENT_KEY)
      await dropAll()
    }
    const pending: PendingAuth = {
      verifier: randomString(48),
      state: randomString(24),
      returnTo: options.returnTo ?? window.location.pathname + window.location.search,
    }
    sessionStorage.setItem(PENDING_KEY, JSON.stringify(pending))
    const params = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: SCOPE,
      state: pending.state,
      code_challenge: await challengeFor(pending.verifier),
      code_challenge_method: 'S256',
      ui_locales: i18n.global.locale.value,
    })
    if (options.silent) params.set('prompt', 'none')
    window.location.assign(`${config.apiUrl}/oauth/authorize?${params}`)
    // La página se va: quien espere aquí no debe seguir
    return new Promise<never>(() => {})
  }

  /**
   * Procesa la vuelta a /auth/callback. Devuelve la ruta que se había pedido. Si la conexión se corta justo
   * aquí, la sesión se queda sin saber: el router sigue como si la web se acabara de abrir sin conexión.
   */
  async function handleCallback(query: URLSearchParams): Promise<string> {
    const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as PendingAuth | null
    sessionStorage.removeItem(PENDING_KEY)
    // La página se ha recargado después de canjear el código
    if (!pending) throw new Error('stale')
    if (query.get('state') !== pending.state) throw new Error('state')
    if (query.has('error')) {
      // login_required tras un intento silencioso: no hay sesión en el servidor
      await forget('anonymous')
      return pending.returnTo
    }
    try {
      keep(
        await requestToken({
          grant_type: 'authorization_code',
          code: query.get('code') ?? '',
          redirect_uri: config.redirectUri,
          code_verifier: pending.verifier,
          device_name: deviceName(navigator.userAgent),
          device_key: deviceKey(),
        }),
      )
    } catch (error) {
      if (!(error instanceof ApiError)) throw error
      connection.report(false)
    }
    sessionStorage.removeItem(SILENT_KEY)
    return pending.returnTo
  }

  /**
   * Al arrancar sin token: intento silencioso. La marca de tiempo evita repetirlo en la misma cadena
   * de redirecciones cuando el servidor responde que no hay sesión.
   */
  async function restore(returnTo?: string): Promise<void> {
    if (accessToken) return
    if (Date.now() - Number(sessionStorage.getItem(SILENT_KEY) ?? 0) < SILENT_RETRY_MS) {
      status.value = 'anonymous'
      return
    }
    sessionStorage.setItem(SILENT_KEY, String(Date.now()))
    await login({ silent: true, returnTo })
  }

  /** Se ha abierto sin conexión: si hay recetas guardadas se pueden leer. Devuelve si las hay. */
  async function openSaved(): Promise<boolean> {
    account.value = await savedAccount()
    if (account.value) status.value = 'offline'
    return account.value !== null
  }

  /** Ha vuelto la conexión: se recupera la sesión, que es ir al servidor y volver. */
  async function reconnect(returnTo?: string): Promise<void> {
    sessionStorage.removeItem(SILENT_KEY)
    await restore(returnTo)
  }

  async function getToken(): Promise<string | null> {
    // Sin sesión no merece la pena preguntar: diría que no hay permiso, y lo que no hay es conexión
    if (status.value === 'offline') throw new ApiError(0, 'offline', '')
    if (accessToken && Date.now() > expiresAt - RENEW_MARGIN_MS / 2) await refresh()
    return accessToken
  }

  /**
   * Renueva los tokens. Una sola renovación a la vez: el token de renovación vale una vez, y usarlo
   * dos cierra la sesión. Si falla la red, la sesión se conserva y se vuelve a intentar después.
   */
  function refresh(): Promise<boolean> {
    if (!refreshToken) return Promise.resolve(false)
    refreshing ??= requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken })
      .then((tokens) => {
        keep(tokens)
        return true
      })
      .catch((error: unknown) => {
        if (error instanceof SessionClosed) void forget('expired')
        return false
      })
      .finally(() => {
        refreshing = null
      })
    return refreshing
  }

  async function loadAccount(): Promise<Account> {
    if (status.value === 'offline' && account.value) return account.value
    const mine = (await api<{ data: Account }>('/me')).data
    // Una sesión puede acabar sin pasar por «Salir»: lo que dejó otra cuenta en este navegador no es de esta.
    // Antes de decir quién ha entrado: el editor espera a saberlo para leer su borrador
    const owner = read('owner')
    if (owner && owner !== mine.id) {
      forgetDrafts()
      forgetSearches()
    }
    write('owner', mine.id)
    account.value = mine
    void keepAccount(account.value)
    return account.value
  }

  /** Cierra esta sesión en la API y, después, la del navegador en el servidor. */
  async function logout(): Promise<void> {
    await api('/me/devices/current', { method: 'DELETE' }).catch(() => undefined)
    await forget('anonymous')
    sessionStorage.setItem(SILENT_KEY, String(Date.now()))
    window.location.assign(`${config.apiUrl}/salir?${new URLSearchParams({ return: window.location.origin })}`)
  }

  function keep(tokens: TokenResponse): void {
    accessToken = tokens.access_token
    refreshToken = tokens.refresh_token
    expiresAt = Date.now() + tokens.expires_in * 1000
    status.value = 'authenticated'
    clearTimeout(timer)
    timer = setTimeout(() => void refresh(), Math.max(10_000, tokens.expires_in * 1000 - RENEW_MARGIN_MS))
  }

  /** Ya no hay sesión. Devuelve cuándo se ha borrado también lo que había guardado. */
  function forget(next: 'anonymous' | 'expired'): Promise<void> {
    clearTimeout(timer)
    accessToken = null
    refreshToken = null
    expiresAt = 0
    account.value = null
    status.value = next
    return dropAll()
  }

  return {
    status,
    account,
    isAuthenticated,
    login,
    handleCallback,
    restore,
    openSaved,
    reconnect,
    getToken,
    refresh,
    loadAccount,
    logout,
    forget,
  }
})

async function requestToken(body: Record<string, string>): Promise<TokenResponse> {
  const response = await fetch(`${config.apiUrl}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams({ client_id: config.clientId, ...body }),
    credentials: 'omit',
  }).catch(() => {
    throw new ApiError(0, 'offline', '')
  })
  if (response.status === 400 || response.status === 401) throw new SessionClosed()
  if (!response.ok) throw new Error(`token ${response.status}`)
  return (await response.json()) as TokenResponse
}
