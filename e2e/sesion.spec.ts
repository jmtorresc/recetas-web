import { API, expect, mockApi, recipePath, test } from './api'

test('sin sesión se va a la bienvenida y, al entrar, a la página que se pidió', async ({ page }) => {
  const api = await mockApi(page, { signedIn: false })
  await page.goto('/recetas?q=ajo')
  await expect(page).toHaveURL('/bienvenida?ir=/recetas?q=ajo')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El recetario de casa, siempre a mano')

  api.signedIn = true
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/recetas?q=ajo')
  await expect(page.getByRole('heading', { name: 'Resultados de «ajo»' })).toBeVisible()

  const [silent, asked] = api.authorizations
  expect(silent.get('prompt')).toBe('none')
  expect(asked.get('prompt')).toBeNull()
  expect(asked.get('code_challenge_method')).toBe('S256')
  expect(asked.get('scope')).toBe('recipes:read recipes:write account')
  expect(api.tokens).toHaveLength(1)
  expect(api.tokens[0].get('code_verifier')!.length).toBeGreaterThanOrEqual(43)
})

test('no se vuelve a otro sitio que no sea la web', async ({ page }) => {
  const api = await mockApi(page, { signedIn: false })
  await page.goto('/bienvenida?ir=//malo.example')
  api.signedIn = true
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page).toHaveURL('/')
})

test('al recargar se recupera la sesión sin preguntar y sin guardar los tokens', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  await expect(page.getByRole('article').first()).toBeVisible()
  await page.reload()
  await expect(page.getByRole('article').first()).toBeVisible()
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]))
  expect(stored).not.toMatch(/acceso|renovacion/)
})

test('si la sesión se cierra desde fuera, avisa y deja volver a entrar en el mismo sitio', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas')
  await expect(page.getByRole('article').first()).toBeVisible()

  api.revoked = true
  await page.getByRole('link', { name: 'Dulces' }).click()
  await expect(page.getByRole('dialog', { name: 'Tu sesión ha caducado' })).toBeVisible()

  api.revoked = false
  await page.getByRole('button', { name: 'Entrar' }).click()
  await expect(page.getByRole('heading', { name: 'Dulces' })).toBeVisible()
})

test('salir cierra la sesión en la API y en el servidor', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await page.getByText('Cerrar sesión').click()
  await expect(page.getByRole('heading', { name: 'Hasta luego' })).toBeVisible()
  expect(api.calls).toContain('DELETE /me/devices/current')
})

test('«Borrar mis datos» lleva a la página de la cuenta y no deja copia en el navegador', async ({ page }) => {
  await mockApi(page)
  await page.route(`${API}/cuenta/datos`, (route) =>
    route.fulfill({ contentType: 'text/html', body: '<h1>Tu cuenta</h1>' }),
  )
  await page.goto(recipePath(1))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  const origin = new URL(page.url()).origin
  const saved = () =>
    page.evaluate(async () => (await caches.keys()).filter((key) => !key.startsWith('recetas-')).length)
  await expect.poll(saved).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await page.getByRole('button', { name: 'Borrar mis datos' }).click()
  await expect(page).toHaveURL(`${API}/cuenta/datos`)
  await page.goto(`${origin}/config.js`)
  expect(await saved()).toBe(0)
})

test('quien administra llega a los usuarios desde su menú, y los demás no lo ven', async ({ page }) => {
  const api = await mockApi(page, { admin: true })
  await page.goto('/')
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  const users = page.getByRole('link', { name: 'Gestionar los usuarios' })
  await expect(users).toHaveAttribute('href', `${API}/cuenta/usuarios`)

  api.admin = false
  await page.reload()
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await expect(page.getByRole('button', { name: 'Borrar mis datos' })).toBeVisible()
  await expect(users).toHaveCount(0)
})
