import { config } from '@/config'
import { ApiError } from './error'

interface Hooks {
  /** Token de acceso vigente, o null sin sesión. */
  getToken: () => Promise<string | null>
  /** Ante un 401: renueva el token. Devuelve si merece la pena repetir la petición. */
  onUnauthorized: () => Promise<boolean>
  /** Idioma de los mensajes de la API. */
  locale: () => string
  /** Si la petición ha llegado al servidor, con la respuesta que sea, o no ha podido. */
  onReached: (reached: boolean) => void
}

let hooks: Hooks = {
  getToken: () => Promise.resolve(null),
  onUnauthorized: () => Promise.resolve(false),
  locale: () => 'es',
  onReached: () => undefined,
}

/** Lo que se espera a que empiece a llegar algo: con mala cobertura, el navegador puede tardar minutos en rendirse. */
const READ_TIMEOUT_MS = 15_000

export function configureHttp(next: Hooks): void {
  hooks = next
}

export type Query = Record<string, string | number | boolean | null | undefined>

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  query?: Query
  signal?: AbortSignal
}

/** Segmento de una ruta de la API: una palabra («recipes») o un identificador. */
const SAFE_SEGMENT = /^[A-Za-z0-9_-]+$/

/**
 * URL de la API v1. La ruta solo admite palabras e identificadores (sin «..», «?» ni «#») y la
 * consulta va en `query`: lo que haya en la dirección de la web no puede llevar la petición, con el
 * token, a otra ruta ni añadirle parámetros.
 */
export function apiUrl(path: string, query: Query = {}): URL {
  const segments = path.replace(/^\/+|\/+$/g, '').split('/')
  if (!segments.every((segment) => SAFE_SEGMENT.test(segment))) {
    throw new ApiError(400, 'bad_request', `Ruta de la API no válida: ${path}`)
  }
  const url = new URL(`${config.apiUrl}/api/v1/${segments.join('/')}`)
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return url
}

/** Petición a la API v1 con el token de la sesión. */
export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const url = apiUrl(path, options.query)
  const response = await authorized(() => send(url, options))
  return (response.status === 204 ? undefined : await response.json()) as T
}

/** Un fichero de la API v1, como la ficha de una receta en PDF. */
export async function download(path: string, query: Query = {}): Promise<Blob> {
  const url = apiUrl(path, query)
  const response = await authorized(() => send(url, {}))
  return response.blob()
}

export interface UploadOptions {
  signal?: AbortSignal
  /** Lo que se ha enviado ya, de 0 a 1. */
  onProgress?: (part: number) => void
}

/** Sube un fichero a la API v1, en el campo `file`. */
export async function upload<T>(path: string, file: File, options: UploadOptions = {}): Promise<T> {
  const url = apiUrl(path)
  const response = await authorized(() => sendFile(url, file, options))
  return (await response.json()) as T
}

/** Envía y, ante un 401, renueva el token y repite una vez. */
async function authorized(request: () => Promise<Response>): Promise<Response> {
  const first = await request()
  const response = first.status === 401 && (await hooks.onUnauthorized()) ? await request() : first
  if (!response.ok) throw await ApiError.from(response)
  return response
}

async function commonHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': hooks.locale() }
  const token = await hooks.getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  return headers
}

/** Con XMLHttpRequest: `fetch` no dice cuánto se ha enviado. */
async function sendFile(url: URL, file: File, { signal, onProgress }: UploadOptions): Promise<Response> {
  const headers = await commonHeaders()
  signal?.throwIfAborted()
  const body = new FormData()
  body.append('file', file)

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest()
    request.open('POST', url)
    for (const [name, value] of Object.entries(headers)) request.setRequestHeader(name, value)
    request.upload.addEventListener('progress', ({ loaded, total }) => onProgress?.(total ? loaded / total : 0))
    request.addEventListener('load', () => {
      hooks.onReached(true)
      const wait = request.getResponseHeader('Retry-After')
      resolve(
        new Response(request.responseText, { status: request.status, headers: wait ? { 'Retry-After': wait } : {} }),
      )
    })
    request.addEventListener('error', () => reject(unreachable()))
    signal?.addEventListener('abort', () => {
      request.abort()
      reject(signal.reason as DOMException)
    })
    request.send(body)
  })
}

async function send(url: URL, options: RequestOptions): Promise<Response> {
  const headers = await commonHeaders()
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const method = options.method ?? 'GET'
  // Solo al leer: lo que se manda puede haber llegado aunque tarde la respuesta
  const abort = new AbortController()
  const timer = method === 'GET' ? setTimeout(() => abort.abort(), READ_TIMEOUT_MS) : undefined
  const cancel = () => abort.abort(options.signal!.reason)
  if (options.signal?.aborted) cancel()
  options.signal?.addEventListener('abort', cancel, { once: true })

  try {
    const response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: abort.signal,
      credentials: 'omit',
    })
    hooks.onReached(true)
    return response
  } catch (error) {
    // Una petición cancelada no es un fallo de la red
    if (options.signal?.aborted) throw error
    throw unreachable()
  } finally {
    clearTimeout(timer)
  }
}

function unreachable(): ApiError {
  hooks.onReached(false)
  return new ApiError(0, 'offline', '')
}
