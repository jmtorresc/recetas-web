/**
 * Service worker. Guarda los ficheros de la web, para dos cosas: que se abra sin conexión y que una
 * pestaña abierta siga teniendo los suyos aunque se publique otra versión. De la API no guarda nada: las
 * recetas para leer sin conexión y sus fotos las guarda y las borra la web (src/api/saved.ts), y aquí solo se
 * leen las fotos, porque una <img> no puede pedirlas de otra manera.
 *
 * vite.config.ts pone aquí la versión y los ficheros al compilar. En desarrollo no se usa.
 */
const CACHE = 'recetas-__VERSION__'
/** Llevan un resumen de su contenido en el nombre: no cambian nunca. */
const ASSETS = __ASSETS__
const PAGE = '/'
const CONFIG = '/config.js'
/** Las direcciones de la web. En producción comparte dominio con la API, y lo suyo no se toca. */
const ROUTES = /^\/($|(recetas|organizar)(\/|$)|bienvenida$|sin-conexion$|auth\/)/
/** Una foto de una receta, en la API: `/img/{foto}/{tamaño}`. */
const PHOTO = /^\/img\/([\w-]+)\/(\w+)$/
/** Con mala cobertura, una petición puede tardar minutos en fallar. Pasado esto se usa lo guardado. */
const PATIENCE_MS = 4000

self.addEventListener('install', (event) => event.waitUntil(install()))
self.addEventListener('activate', (event) => event.waitUntil(activate()))
self.addEventListener('fetch', (event) => {
  const { request } = event
  const { origin, pathname } = new URL(request.url)
  if (request.method !== 'GET') return
  if (request.destination === 'image' && PHOTO.test(pathname)) return event.respondWith(photo(request, pathname))
  if (origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    if (ROUTES.test(pathname)) event.respondWith(page(event))
  } else if (pathname.startsWith('/assets/')) event.respondWith(asset(request))
  else if (pathname === CONFIG) event.respondWith(config(request))
})

async function install() {
  const cache = await caches.open(CACHE)
  await Promise.all([
    // Los que no han cambiado se toman de la versión anterior
    ...ASSETS.map(async (url) => cache.put(url, (await find(url)) ?? (await download(url)))),
    ...[PAGE, CONFIG].map(async (url) => cache.put(url, await download(url, { cache: 'reload' }))),
  ])
  await self.skipWaiting()
}

async function activate() {
  // Se queda también la versión anterior, por si hay alguna pestaña abierta con ella
  const others = (await caches.keys()).filter((key) => key.startsWith('recetas-') && key !== CACHE)
  await Promise.all(others.slice(0, -1).map((key) => caches.delete(key)))
  await self.registration.navigationPreload?.enable()
  await self.clients.claim()
}

async function download(url, options) {
  const response = await fetch(url, options)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  return response
}

/** Sin mirar `Vary`: la página pide sus scripts con `Origin` y aquí se guardaron sin él. */
const EXACT_URL = { ignoreVary: true }
/** En la versión actual o en la anterior. */
const find = (request) => caches.match(request, EXACT_URL)
const saved = async (url) => (await caches.open(CACHE)).match(url, EXACT_URL)

/** Lo que conteste la red si no se hace esperar; si no, lo guardado. Sin nada guardado, se espera. */
async function networkOr(request, fallback, patience = PATIENCE_MS) {
  try {
    const answer = await Promise.race([request, new Promise((resolve) => setTimeout(resolve, patience))])
    if (answer) return answer
    return (await fallback()) ?? (await request)
  } catch {
    return (await fallback()) ?? Response.error()
  }
}

/** Hasta cuándo se da la red por perdida: si la página no ha llegado a tiempo, no se espera otra vez por lo demás. */
let hopelessUntil = 0

/** Con red, siempre la última versión. */
function page(event) {
  const request = (async () => (await event.preloadResponse) ?? (await fetch(event.request)))()
  hopelessUntil = 0
  return networkOr(request, () => {
    hopelessUntil = Date.now() + PATIENCE_MS
    return saved(PAGE)
  })
}

async function asset(request) {
  return (await find(request)) ?? fetch(request)
}

/** Es lo primero que pide la web: si no llega, se le dice que el servidor no responde (src/config.ts). */
function config(request) {
  const last = async () => {
    const response = await saved(CONFIG)
    if (!response) return undefined
    return new Response(`${await response.text()}\nwindow.__RECETAS_OFFLINE__ = true`, {
      headers: { 'Content-Type': 'text/javascript' },
    })
  }
  return networkOr(fetch(request), last, Date.now() < hopelessUntil ? 0 : PATIENCE_MS)
}

/** La web guarda un solo tamaño de cada foto, que vale para todos menos para verla a pantalla completa. */
async function photo(request, pathname) {
  const [, id, size] = PHOTO.exec(pathname)
  const kept = () => caches.match(`/copia/fotos/${id}`)
  if (size === 'large') return networkOr(fetch(request), kept)
  return (await kept()) ?? fetch(request)
}
