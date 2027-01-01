import { expect, goOffline, mockApi, recipeId, recipePath, test } from './api'

test('se navega con la barra de abajo y las categorías salen en un cajón', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await page.getByRole('link', { name: 'Recetas', exact: true }).last().click()
  await expect(page).toHaveURL('/recetas')
  await page.getByRole('button', { name: 'Categorías' }).click()
  await page.getByRole('link', { name: 'Primeros Platos' }).click()
  await expect(page.getByRole('heading', { name: 'Primeros Platos' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Aperitivos' })).not.toBeInViewport()
  await page.getByRole('button', { name: 'Categorías' }).click()
  await page.getByRole('link', { name: 'Horno' }).click()
  await expect(page.getByRole('heading', { name: 'Horno' })).toBeVisible()

  const bar = page.getByRole('navigation', { name: 'Navegación principal' })
  await bar.getByRole('link', { name: 'Favoritas' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Favoritas' })).toBeVisible()
  await expect(bar.getByRole('link', { name: 'Favoritas' })).toHaveAttribute('aria-current', 'page')
  await expect(bar.getByRole('link', { name: 'Recetas' })).toHaveAttribute('aria-current', 'false')
})

test('en la pantalla más estrecha nada se sale por los lados', async ({ page }) => {
  const api = await mockApi(page, { admin: true })
  api.organized.tags.push({
    id: 'l',
    name: 'Unaetiquetalarguísimasinespacios'.slice(0, 40),
    slug: 'l',
    recipes_count: 1,
  })
  api.personal.set(recipeId(1), { is_favorite: true, rating: 4, notes: 'Unanotalarguísimasinespacios'.repeat(6) })
  api.cooked.set(recipeId(1), ['2026-11-02'])
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of [
    '/',
    '/recetas',
    '/recetas?q=nada',
    recipePath(1),
    recipePath(4),
    '/recetas?favoritas=1',
    '/organizar',
    '/organizar/etiquetas',
    '/organizar/fuentes',
    '/no-existe',
  ]) {
    await page.goto(path)
    await expect(page.getByRole('navigation').last()).toBeVisible()
    await page.waitForLoadState('networkidle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320)
  }
  // Sin servidor no hay sesión, y sin ella no hay barra de navegación
  const comeBack = await goOffline(page, api)
  await page.goto('/sin-conexion')
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'sin conexión').toBeLessThanOrEqual(320)
  // Con recetas guardadas sí: lo que no cabe es el aviso
  for (const path of ['/recetas', '/recetas?q=nada', recipePath(1), recipePath(2)]) {
    await page.goto(path)
    await expect(page.getByText('Sin conexión.')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(320)
  }
  await comeBack()
  // El editor no lleva la barra de navegación: abajo están sus botones
  await page.goto(`${recipePath(1)}/editar`)
  await page
    .getByRole('button', { name: /^Se entiende/ })
    .first()
    .click()
  await expect(page.locator('.v-bottom-navigation')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'editor').toBeLessThanOrEqual(320)
})

test('en el editor las filas se arrastran con el dedo', async ({ page }) => {
  await mockApi(page)
  await page.goto(`${recipePath(1)}/editar`)
  const steps = page.getByRole('region', { name: 'Preparación' })
  const first = steps.getByRole('button', { name: 'Mover «Paso 1»' })
  await steps.getByRole('listitem').last().scrollIntoViewIfNeeded()
  const from = (await first.boundingBox())!
  const to = (await steps.getByRole('button', { name: 'Mover «Paso 3»' }).boundingBox())!
  const touch = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', y: number) =>
    touch.send('Input.dispatchTouchEvent', {
      ...{ type, touchPoints: type === 'touchEnd' ? [] : [{ x: from.x + 14, y }] },
    })
  await send('touchStart', from.y + 18)
  await page.waitForTimeout(250)
  for (let part = 1; part <= 12; part++) await send('touchMove', from.y + 18 + ((to.y + 20 - from.y) * part) / 12)
  await send('touchEnd', 0)
  await expect(steps.getByRole('textbox').last()).toHaveValue('Mezclar la harina con el huevo.')
})

test('las fotos se pasan con el dedo', async ({ page }) => {
  await mockApi(page)
  await page.goto(recipePath(4))
  await page.getByRole('button', { name: 'Ampliar la foto: La tarta entera' }).tap()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Foto 1 de 3')).toBeVisible()
  const touch = await page.context().newCDPSession(page)
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 350 }] })
  await send('touchStart', 330)
  for (let x = 310; x >= 60; x -= 25) await send('touchMove', x)
  await send('touchEnd', 0)
  await expect(dialog.getByText('Foto 2 de 3')).toBeVisible()
  await expect(page).toHaveURL(/foto=2$/)
  await page.goBack()
  await expect(dialog).toBeHidden()
})

test('en el modo cocina los ingredientes se cambian por el paso', async ({ page }) => {
  await mockApi(page)
  await page.goto(`${recipePath(1)}?paso=1`)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Mezclar la harina con el huevo.')).toBeVisible()
  await expect(dialog.getByText('200 gr. de harina')).toBeHidden()
  await dialog.getByRole('button', { name: 'Ingredientes' }).click()
  await expect(dialog.getByText('200 gr. de harina')).toBeVisible()
  // En el borde de abajo: la barra de navegación no lo tapa
  const next = dialog.getByRole('button', { name: 'Siguiente' })
  await next.click({ position: { x: 40, y: (await next.boundingBox())!.height - 4 } })
  await expect(dialog.getByText('Extender la masa')).toBeVisible()
  await expect(dialog.getByText('200 gr. de harina')).toBeHidden()
})

test('en el modo cocina se cambia de paso arrastrando', async ({ page }) => {
  await mockApi(page)
  await page.goto(`${recipePath(1)}?paso=1`)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Paso 1 de 3')).toBeVisible()
  const touch = await page.context().newCDPSession(page)
  const drag = async (from: number, to: number) => {
    const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
      touch.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 350 }] })
    await send('touchStart', from)
    for (let n = 1; n <= 8; n++) await send('touchMove', from + ((to - from) * n) / 8)
    await send('touchEnd', to)
  }
  await drag(330, 60)
  await expect(dialog.getByText('Paso 2 de 3')).toBeVisible()
  await drag(60, 330)
  await expect(dialog.getByText('Paso 1 de 3')).toBeVisible()
  // En el último no se termina arrastrando
  await page.goto(`${recipePath(1)}?paso=3`)
  await expect(dialog.getByText('Paso 3 de 3')).toBeVisible()
  await drag(330, 60)
  await expect(dialog.getByText('Paso 3 de 3')).toBeVisible()
})
