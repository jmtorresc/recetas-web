import type { Page } from '@playwright/test'
import { expect, mockApi, recipeId, recipePath, test } from './api'

/** La web instalada: manifiesto, service worker y arranque sin conexión. */
test.use({ serviceWorkers: 'allow' })

/** Espera a que el service worker haya guardado los ficheros y se ocupe ya de la página. */
async function ready(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller)
      await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve))
  })
}

test('se puede instalar: el manifiesto y sus iconos son lo que dicen', async ({ page, request }) => {
  await mockApi(page)
  await page.goto('/bienvenida')
  const link = page.locator('link[rel="manifest"]')
  const response = await request.get((await link.getAttribute('href'))!)
  expect(response.headers()['content-type']).toContain('application/manifest+json')
  const manifest = (await response.json()) as {
    start_url: string
    display: string
    icons: { src: string; sizes: string; type: string; purpose?: string }[]
    shortcuts: { url: string }[]
  }
  expect(manifest).toMatchObject({ start_url: '/', display: 'standalone' })
  expect(manifest.icons.map(({ purpose }) => purpose)).toContain('maskable')

  const touch = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const { src, sizes, type } of [...manifest.icons, { src: touch!, sizes: '180x180', type: 'image/png' }]) {
    const icon = await request.get(src)
    expect(icon.headers()['content-type'], src).toBe(type)
    // El ancho y el alto de un PNG están en los bytes 16 a 23
    const bytes = await icon.body()
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, src).toBe(sizes)
  }
})

/** Sin red, ni hacia la web ni hacia la API. */
async function cut(page: Page, api: Awaited<ReturnType<typeof mockApi>>, offline = true): Promise<void> {
  api.offline = offline
  await page.context().setOffline(offline)
}

/** Lo que hay guardado en el navegador que es de la cuenta y no de la web. */
const kept = (page: Page) =>
  page.evaluate(async () => {
    const found: string[] = []
    for (const name of await caches.keys())
      for (const { url } of await (await caches.open(name)).keys()) found.push(new URL(url).pathname)
    return found.filter((path) => path.startsWith('/copia/')).sort()
  })

test('sin conexión y sin nada guardado se abre, lo dice y sigue donde iba al volver la red', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas?q=ajo')
  await expect(page.getByRole('article')).toHaveCount(3)
  await ready(page)

  await cut(page, api)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'No se puede llegar al servidor' })).toBeVisible()
  await expect(page).toHaveURL('/sin-conexion?ir=/recetas?q=ajo')
  // La hoja de estilos y el tema también están: la CSP de la página guardada sigue valiendo
  await expect(page.getByRole('button', { name: 'Reintentar' })).toHaveCSS('border-radius', /px/)
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'No se puede llegar al servidor' })).toBeVisible()

  await cut(page, api, false)
  await expect(page).toHaveURL('/recetas?q=ajo')
  await expect(page.getByRole('article')).toHaveCount(3)
})

test('con red pero sin llegar al servidor, tampoco sale el error del navegador', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/')
  await ready(page)
  await cut(page, api)
  // El navegador cree que hay red, como con una wifi que no lleva a ninguna parte
  await page.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => true }))
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'No se puede llegar al servidor' })).toBeVisible()
  // Cuando el servidor responde, se abre sola aunque el navegador no avise de nada
  await cut(page, api, false)
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('search')).toBeVisible()
})

test('las recetas que ya se han abierto se leen sin conexión, y no se pueden cambiar', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  await page.goto(recipePath(4))
  await page.getByRole('button', { name: /^Favorita/ }).click()
  await expect.poll(() => api.personal.get(recipeId(4))).toEqual({ is_favorite: true })
  await expect.poll(async () => (await kept(page)).filter((path) => path.includes('fotos'))).toHaveLength(3)
  await ready(page)

  // La web se abre de cero, sin red
  await cut(page, api)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 4' })).toBeVisible()
  await expect(page.getByText('Sin conexión. Puedes leer las recetas que ya habías abierto.')).toBeVisible()
  const cover = page.getByRole('button', { name: 'Ampliar la foto: La tarta entera' }).locator('img')
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  for (const name of ['Editar', 'Más opciones', 'Cocinada hoy', 'Añadir una nota'])
    await expect(page.getByRole('button', { name }).or(page.getByRole('link', { name }))).toBeHidden()

  // Cocinar no necesita al servidor
  await page.getByRole('button', { name: 'Cocinar' }).click()
  await expect(page.getByText('Paso 1 de 3')).toBeVisible()
  await page.goBack()

  await page.getByRole('link', { name: 'Coquus', exact: true }).first().click()
  await page.getByRole('link', { name: 'Todas las recetas', exact: true }).click()
  await expect(page.getByText('2 recetas guardadas en este dispositivo')).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.getByRole('link', { name: 'Añadir receta' })).toBeHidden()
  await page.getByRole('link', { name: 'Favoritas' }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('searchbox').or(page.getByRole('combobox')).first().fill('harinas')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('article')).toHaveCount(1)

  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await expect(page.getByText('Ana María López')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Cerrar sesión/ })).toBeDisabled()
  await page.keyboard.press('Escape')

  // La que no se ha abierto nunca
  await page.goto(recipePath(3))
  await expect(page.getByText('Esta receta no está guardada en este dispositivo.')).toBeVisible()
  expect(api.authorizations).toHaveLength(2)
})

test('al volver la red, la receta que se está leyendo no se interrumpe', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  await ready(page)
  await expect.poll(() => kept(page)).toHaveLength(2)
  await cut(page, api)
  await page.reload()
  await expect(page.getByText('Sin conexión.')).toBeVisible()

  await cut(page, api, false)
  await expect(page.getByText('Ya hay conexión.')).toBeVisible()
  expect(api.authorizations).toHaveLength(1)
  await page.getByRole('button', { name: 'Conectar' }).click()
  await expect(page.getByRole('link', { name: 'Editar' })).toBeVisible()
  await expect(page).toHaveURL(recipePath(1))
  expect(api.authorizations).toHaveLength(2)

  // En el listado no hay nada que interrumpir: se conecta sola
  await cut(page, api)
  await page.goto('/recetas')
  await expect(page.getByText('1 receta guardada en este dispositivo')).toBeVisible()
  await cut(page, api, false)
  await expect(page.getByRole('article')).toHaveCount(24)
})

test('si se corta con la web abierta, se abren las guardadas y al volver se pide lo que falta', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  await page.goto('/recetas')
  await expect(page.getByRole('article')).toHaveCount(24)
  await ready(page)
  await cut(page, api)
  await page.getByRole('link', { name: 'Receta 2', exact: true }).click()
  await expect(page.getByText('Esta receta no está guardada en este dispositivo.')).toBeVisible()
  await expect(page.getByText('Sin conexión.')).toBeVisible()
  await page.goBack()
  // Lo que ya estaba a la vista no se cambia por lo guardado
  await expect(page.getByRole('article')).toHaveCount(24)
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  await page.goBack()
  await page.getByRole('link', { name: 'Receta 2', exact: true }).click()

  await cut(page, api, false)
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 2' })).toBeVisible()
  await expect(page.getByText('Sin conexión.')).toBeHidden()
  // Es la misma página: la sesión no se ha tenido que recuperar
  expect(api.authorizations).toHaveLength(2)
})

test('sin conexión no se escriben recetas: se dice, y se puede ir a las guardadas', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  await ready(page)
  await expect.poll(() => kept(page)).toHaveLength(2)
  await cut(page, api)
  await page.goto('/recetas/nueva')
  await expect(page.getByRole('heading', { level: 1, name: 'No se puede llegar al servidor' })).toBeVisible()
  await page.getByRole('link', { name: 'Ver las recetas guardadas' }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.goBack()
  await cut(page, api, false)
  await expect(page).toHaveURL('/recetas/nueva')
  await expect(page.getByRole('textbox', { name: 'Título' })).toBeVisible()
})

test('lo guardado es solo lo que se ha abierto, y no queda nada al acabar la sesión', async ({ page }) => {
  const api = await mockApi(page)
  const open = async () => {
    await page.goto(recipePath(4))
    await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 4' })).toBeVisible()
    await ready(page)
    await expect
      .poll(() => kept(page))
      .toEqual([
        '/copia/cuenta',
        ...['foto-1', 'foto-2', 'foto-3'].map((id) => `/copia/fotos/${id}`),
        `/copia/recetas/${recipeId(4)}`,
      ])
  }
  await page.goto('/recetas')
  await expect(page.getByRole('article')).toHaveCount(24)
  await open()
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await page.getByRole('button', { name: 'Cerrar sesión' }).click()
  await expect(page.getByRole('heading', { name: 'Hasta luego' })).toBeVisible()
  api.signedIn = true
  await page.goto('/bienvenida')
  expect(await kept(page)).toEqual([])

  // La cierran desde otro dispositivo
  await page.evaluate(() => sessionStorage.clear())
  await open()
  api.signedIn = false
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
  expect(await kept(page)).toEqual([])
})

test('avisa de que hay una versión nueva, y al actualizar se carga', async ({ page }) => {
  await page.clock.install()
  await mockApi(page)
  await page.goto('/recetas')
  await expect(page.getByRole('article')).toHaveCount(24)
  let published = false
  await page.route('**/', async (route) => {
    if (route.request().isNavigationRequest() || !published) return route.fallback()
    const response = await route.fetch()
    await route.fulfill({ response, body: (await response.text()).replace(/\/assets\/index-/g, '/assets/otra-') })
  })
  const notice = page.getByText('Hay una versión nueva de Coquus.')
  await page.clock.fastForward('01:10:00')
  await expect(notice).toBeHidden()
  published = true
  await page.clock.fastForward('01:10:00')
  await expect(notice).toBeVisible()
  await page.evaluate(() => ((window as { before?: boolean }).before = true))
  await page.getByRole('button', { name: 'Actualizar' }).click()
  // Si se pregunta justo mientras se recarga, la consulta falla: se vuelve a preguntar
  const before = () => page.evaluate(() => (window as { before?: boolean }).before).catch(() => true)
  await expect.poll(before).toBeUndefined()
  await expect(page.getByRole('article')).toHaveCount(24)
})

test('el menú de la cuenta ofrece instalarla cuando el navegador lo permite', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible()
  const install = page.getByRole('button', { name: 'Instalar la aplicación' })
  await expect(install).toBeHidden()

  await page.evaluate(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true })
    Object.assign(event, { prompt: () => ((window as { asked?: boolean }).asked = true) })
    window.dispatchEvent(event)
  })
  await install.click()
  expect(await page.evaluate(() => (window as { asked?: boolean }).asked)).toBe(true)
  // El aviso del navegador se puede usar una sola vez
  await expect(install).toBeHidden()
})
