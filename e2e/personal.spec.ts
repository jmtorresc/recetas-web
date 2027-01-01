import { expect, mockApi, recipeId, recipePath, test } from './api'

/** 24 de diciembre de 2026, a mediodía. */
const TODAY = new Date(2026, 11, 24, 12)

test('se marca una favorita desde el listado y aparece en su sección', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas')
  const heart = page.getByRole('button', { name: 'Favorita: Receta 2', exact: true })
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  // El corazón no abre la receta, aunque toda la tarjeta sea un enlace
  await expect(page).toHaveURL('/recetas')

  const menu = page.getByRole('navigation', { name: 'Navegación principal' })
  await menu.getByRole('link', { name: 'Favoritas' }).click()
  await expect(page).toHaveURL('/recetas?favoritas=1')
  await expect(page.getByRole('heading', { level: 1, name: 'Favoritas' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(menu.getByRole('link', { name: 'Favoritas' })).toHaveAttribute('aria-current', 'page')
  await expect(menu.getByRole('link', { name: 'Todas las recetas' })).not.toHaveAttribute('aria-current', 'page')

  // Al quitarla sigue ahí hasta que se sale, por si ha sido sin querer
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('article')).toHaveCount(1)
  await menu.getByRole('link', { name: 'Todas las recetas' }).click()
  await expect(page.getByRole('article')).toHaveCount(24)
  await menu.getByRole('link', { name: 'Favoritas' }).click()
  await expect(page.getByText('Aún no tienes favoritas')).toBeVisible()
  expect(api.personal.get(recipeId(2))).toEqual({ is_favorite: false })
})

test('lo marcado en la ficha se ve al volver al listado', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Receta 3', exact: true }).click()
  await page.getByRole('button', { name: 'Favorita: Tarta de manzana 3' }).click()
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page.getByRole('button', { name: 'Favorita: Receta 3', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test('si no se puede guardar, el corazón vuelve a como estaba y se avisa', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  const heart = page.getByRole('button', { name: 'Favorita: Tarta de manzana 1' })
  let release!: () => void
  api.holdPersonal = new Promise((resolve) => (release = resolve))
  api.refusePersonal = { status: 500, body: { code: 'server_error', detail: 'Algo ha fallado en el servidor.' } }
  await heart.click()
  await expect(heart).toHaveAttribute('aria-pressed', 'true')
  release()
  await expect(heart).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('Algo ha fallado en el servidor.')).toBeVisible()
})

test('se valora con el ratón y con el teclado, y se quita', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(3))
  await expect(page.getByText('Media: 4,3 (3 valoraciones)')).toBeVisible()
  const stars = page.getByRole('group', { name: 'Tu valoración' })
  const star = (n: number) => stars.getByRole('radio', { name: n === 1 ? '1 estrella' : `${n} estrellas` })
  await star(5).click({ force: true })
  await expect(star(5)).toBeChecked()
  await expect(page.getByText('Media: 4,5 (4 valoraciones)')).toBeVisible()

  await page.keyboard.press('ArrowLeft')
  await expect(star(4)).toBeChecked()
  await expect.poll(() => api.personal.get(recipeId(3))?.rating).toBe(4)

  // Pulsar otra vez la misma la quita, y también hay un botón para ello
  await star(4).click({ force: true })
  await expect(stars.getByRole('radio', { checked: true })).toHaveCount(0)
  await star(2).click({ force: true })
  await page.getByRole('button', { name: 'Quitar', exact: true }).click()
  await expect(stars.getByRole('radio', { checked: true })).toHaveCount(0)
  await expect(page.getByText('Media: 4,3 (3 valoraciones)')).toBeVisible()
  await expect.poll(() => api.personal.get(recipeId(3))?.rating).toBeNull()
})

test('se apunta que se ha cocinado hoy, y se puede quitar', async ({ page }) => {
  await page.clock.setFixedTime(TODAY)
  const api = await mockApi(page)
  api.cooked.set(recipeId(1), ['2026-11-02'])
  await page.goto(recipePath(1))
  await expect(page.getByText('La última vez, el 2 de noviembre de 2026 · 1 vez')).toBeVisible()
  const button = page.getByRole('button', { name: 'Cocinada hoy' })
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('2 veces')).toBeVisible()
  expect(api.cooked.get(recipeId(1))).toEqual(['2026-11-02', '2026-12-24'])

  // También después de recargar
  await page.reload()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByText('La última vez, el 2 de noviembre de 2026 · 1 vez')).toBeVisible()
})

test('al terminar el modo cocina se ofrece apuntarlo', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(`${recipePath(1)}?paso=3`)
  await page.getByRole('dialog').getByRole('button', { name: 'Terminar' }).click()
  await page.getByRole('button', { name: 'Apuntar que la he cocinado' }).click()
  await expect(page.getByRole('button', { name: 'Cocinada hoy' })).toHaveAttribute('aria-pressed', 'true')
  expect(api.cooked.get(recipeId(1))).toHaveLength(1)
})

test('las notas se escriben, se cambian y no se pierden sin avisar', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  await page.getByRole('button', { name: 'Añadir una nota' }).click()
  const field = page.getByRole('textbox', { name: 'Tus notas' })
  await expect(field).toBeFocused()
  await page.keyboard.type('Con menos azúcar.')

  // Salir sin guardar pregunta
  await page.getByRole('button', { name: 'Volver' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar' }).click()
  await expect(field).toHaveValue('Con menos azúcar.')

  // Si no se puede guardar, sigue escrito
  api.refusePersonal = { status: 500, body: { code: 'server_error', detail: 'Algo ha fallado en el servidor.' } }
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByText('Algo ha fallado en el servidor.')).toBeVisible()
  await expect(field).toHaveValue('Con menos azúcar.')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(field).toBeHidden()
  await expect(page.getByText('Con menos azúcar.')).toBeVisible()
  const edit = page.getByRole('button', { name: 'Cambiar tus notas' })
  await expect(edit).toBeFocused()

  // En papel solo salen las notas
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('Con menos azúcar.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cocinada hoy' })).toBeHidden()
  await page.emulateMedia({ media: 'screen' })

  await edit.click()
  await field.fill('  ')
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Añadir una nota' })).toBeVisible()
  expect(api.personal.get(recipeId(1))).toEqual({ notes: null })
})
