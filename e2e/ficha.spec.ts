import { expect, mockApi, recipePath, test } from './api'

test('se abre desde el listado y al volver se sigue donde se estaba', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas?categoria=dulces')
  // Se pulsa en cualquier parte de la tarjeta, no solo en el título
  await page
    .getByRole('article')
    .last()
    .click({ position: { x: 20, y: 20 } })
  await expect(page).toHaveURL(recipePath(24))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 24' })).toBeVisible()
  await expect(page).toHaveTitle('Tarta de manzana 24 · Coquus')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)

  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page).toHaveURL('/recetas?categoria=dulces')
  await expect(page).toHaveTitle('Recetas · Coquus')
  await expect(page.getByRole('article').last()).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200)
})

test('recalcula las cantidades para otras raciones', async ({ page }) => {
  await mockApi(page)
  await page.goto(recipePath(1))
  const ingredients = page.getByRole('region', { name: 'Ingredientes' })
  await expect(ingredients.getByText('4 raciones')).toBeVisible()
  for (let n = 0; n < 4; n++) await page.getByRole('button', { name: 'Una ración más' }).click()
  await expect(ingredients.getByText('8 raciones')).toBeVisible()
  await expect(ingredients.getByRole('checkbox')).toHaveCount(4)
  await expect(ingredients.getByRole('checkbox', { name: '400 gr. de harina' })).toBeVisible()
  await expect(ingredients.getByRole('checkbox', { name: '2 huevos' })).toBeVisible()
  // Un intervalo no se reescribe: se dice por cuánto multiplicarlo
  await expect(ingredients.getByRole('checkbox', { name: '2 ó 3 manzanas multiplicado por 2' })).toBeVisible()
  await expect(ingredients.getByRole('checkbox', { name: 'Canela', exact: true })).toBeVisible()
  await expect(page.getByText('Las cantidades que aparezcan en los pasos son las de la receta original.')).toBeVisible()
})

test('descarga la ficha en PDF con las cantidades que se están viendo', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  for (let n = 0; n < 4; n++) await page.getByRole('button', { name: 'Una ración más' }).click()
  await page.getByRole('button', { name: 'Más opciones' }).click()
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Descargar en PDF' }).click(),
  ])
  expect(file.suggestedFilename()).toBe('Tarta de manzana 1.pdf')
  expect(api.calls.filter((call) => call.includes('/pdf'))).toEqual([
    `GET /recipes/${recipePath(1).split('/').pop()}/pdf?factor=2`,
  ])
})

test('si no dice para cuántos es, multiplica las cantidades', async ({ page }) => {
  await mockApi(page)
  await page.goto(recipePath(2))
  await page.getByRole('button', { name: 'Menos cantidad' }).click()
  await expect(page.getByRole('checkbox', { name: '100 gr. de harina' })).toBeVisible()
  await expect(page.getByRole('checkbox', { name: '½ huevo' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Menos cantidad' })).toBeDisabled()
})

test('lo marcado y las raciones siguen ahí al recargar', async ({ page }) => {
  await mockApi(page)
  await page.goto(recipePath(1))
  await page.getByRole('button', { name: 'Una ración más' }).click()
  await page.getByRole('checkbox').first().check()
  await page.getByRole('button', { name: 'Paso 1 hecho' }).click()
  await page.reload()
  await expect(page.getByText('5 raciones')).toBeVisible()
  await expect(page.getByRole('checkbox').first()).toBeChecked()
  await expect(page.getByRole('button', { name: 'Paso 1 hecho' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Desmarcar todo' }).click()
  await expect(page.getByRole('checkbox').first()).not.toBeChecked()
  await expect(page.getByText('5 raciones')).toBeVisible()
})

test('el modo cocina va paso a paso con la pantalla encendida', async ({ page }) => {
  await page.addInitScript(() => {
    const state = Object.assign(window, { awake: false })
    navigator.wakeLock.request = () => {
      state.awake = true
      const lock = { released: false, release: () => Promise.resolve(void (state.awake = false)) }
      return Promise.resolve(lock as unknown as WakeLockSentinel)
    }
  })
  const awake = () => page.evaluate(() => (window as unknown as { awake: boolean }).awake)
  await mockApi(page)
  await page.goto(recipePath(1))
  await page.getByRole('button', { name: 'Paso 1 hecho' }).click()
  expect(await awake()).toBe(false)

  // Empieza por el primer paso sin hacer
  await page.getByRole('button', { name: 'Cocinar' }).click()
  const dialog = page.getByRole('dialog', { name: 'Modo cocina: Tarta de manzana 1' })
  await expect(dialog.getByText('Paso 2 de 3')).toBeVisible()
  await expect(dialog.getByText('200 gr. de harina')).toBeVisible()
  await expect(page).toHaveURL(`${recipePath(1)}?paso=2`)
  expect(await awake()).toBe(true)

  await page.keyboard.press('ArrowRight')
  await expect(dialog.getByText('Hornear 40 minutos.')).toBeVisible()
  await page.reload()
  await expect(dialog.getByText('Paso 3 de 3')).toBeVisible()
  await dialog.getByRole('button', { name: 'Terminar' }).click()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(recipePath(1))
  expect(await awake()).toBe(false)
  for (const n of [1, 2, 3]) {
    await expect(page.getByRole('button', { name: `Paso ${n} hecho` })).toHaveAttribute('aria-pressed', 'true')
  }
})

test('del modo cocina se sale con «atrás» y con Escape, sin perder el sitio', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  await page.getByRole('button', { name: 'Cocinar' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Siguiente' }).click()
  await expect(dialog.getByText('Paso 2 de 3')).toBeVisible()
  await page.goBack()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(recipePath(1))

  await page.getByRole('button', { name: 'Cocinar' }).click()
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(recipePath(1))
  // Entrar y salir del modo cocina no deja rastro en el historial
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page).toHaveURL('/recetas')
})

test('comparte el enlace y se imprime solo la receta', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await mockApi(page)
  await page.goto(`${recipePath(1)}`)
  await page.getByRole('button', { name: 'Compartir el enlace' }).click()
  await expect(page.getByText('Enlace copiado')).toBeVisible()
  expect(new URL(await page.evaluate(() => navigator.clipboard.readText())).pathname).toBe(recipePath(1))
  await expect(page.getByRole('link', { name: 'De example.org' })).toHaveAttribute('href', 'https://example.org/tarta')

  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('200 gr. de harina')).toBeVisible()
  for (const hidden of ['Volver', 'Cocinar', 'Imprimir']) {
    await expect(page.getByRole('button', { name: hidden })).toBeHidden()
  }
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('color', /^(rgb\(0, 0, 0\)|color\(srgb 0 0 0\))$/)
})

test('una receta que ya no está lo dice, y sin red se puede reintentar o esperar', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(9))
  await expect(page.getByRole('heading', { name: 'Este plato no está en la carta' })).toBeVisible()
  const excuse = page.locator('.not-found__excuse')
  const first = await excuse.textContent()
  await page.getByRole('button', { name: 'Otra excusa' }).click()
  await expect(excuse).not.toHaveText(first ?? '')

  await page.goto('/recetas')
  await expect(page.getByRole('article')).toHaveCount(24)
  api.offline = true
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  const failed = page.getByRole('heading', { level: 1, name: 'No se puede llegar al servidor' })
  await expect(failed).toBeVisible()
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(failed).toBeVisible()
  api.offline = false
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
})

test('la de otra persona se puede denunciar, y la propia no', async ({ page }) => {
  await mockApi(page)
  await page.goto(recipePath(2))
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await expect(page.getByRole('menuitem', { name: 'Denunciar' })).toHaveAttribute('href', /\/denunciar\/[0-9a-f-]{36}$/)

  await page.goto(recipePath(1))
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await expect(page.getByRole('menuitem', { name: 'Eliminar' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Denunciar' })).toHaveCount(0)
})
