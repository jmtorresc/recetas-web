import { expect, mockApi, recipePath, test } from './api'

test('al buscar desde Inicio, el buscador sube y conserva el foco', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '¿Qué cocinamos hoy, Ana?' })).toBeVisible()
  const field = page.getByRole('combobox', { name: 'Buscar recetas' })
  const before = (await field.boundingBox())!.y

  await field.fill('ajo')
  await field.press('Enter')
  await expect(page).toHaveURL('/recetas?q=ajo')
  await expect(page.getByRole('article')).toHaveCount(3)
  await expect(field).toBeFocused()
  await expect.poll(async () => (await field.boundingBox())!.y).toBeLessThan(before - 150)
})

test('Inicio enseña las últimas recetas y las favoritas', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/')
  const newest = page.getByRole('region', { name: 'Últimas recetas' })
  const favorites = page.getByRole('region', { name: 'Favoritas' })
  await expect(newest.getByRole('article')).toHaveCount(12)
  expect(api.calls).toContain('GET /recipes?sort=-created_at&page=1&per_page=24')
  // Sin ninguna, la sección no sale
  await expect(favorites).toHaveCount(0)

  await newest.getByRole('button', { name: 'Favorita: Receta 2', exact: true }).click()
  await newest.getByRole('link', { name: 'Ver todas las recetas' }).click()
  await expect(page).toHaveURL('/recetas?orden=-created_at')
  await page.getByRole('link', { name: 'Inicio' }).first().click()
  await expect(favorites.getByRole('article')).toHaveCount(1)
  await favorites.getByRole('link', { name: 'Ver todas las favoritas' }).click()
  await expect(page).toHaveURL('/recetas?favoritas=1')
})

test('categorías, orden y páginas van en la dirección y se puede volver atrás', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas')
  const menu = page.getByRole('navigation', { name: 'Navegación principal' })
  await menu.getByRole('link', { name: 'Dulces' }).click()
  await expect(page).toHaveURL('/recetas?categoria=dulces')
  await expect(page.getByRole('heading', { name: 'Dulces' })).toBeVisible()

  await page.getByRole('combobox', { name: 'Ordenar por' }).press('ArrowDown')
  await page.getByRole('option', { name: 'Las últimas añadidas' }).click()
  await expect(page).toHaveURL('/recetas?categoria=dulces&orden=-created_at')
  await page.getByRole('button', { name: 'Ir a la página 3' }).click()
  await expect(page).toHaveURL('/recetas?categoria=dulces&orden=-created_at&pagina=3')
  await expect(page.getByRole('article')).toHaveCount(12)
  expect(api.calls).toContain('GET /recipes?category=dulces&sort=-created_at&page=3&per_page=24')

  const asked = api.calls.length
  await page.goBack()
  await expect(page.getByRole('article')).toHaveCount(24)
  // Lo que se acaba de ver no se vuelve a pedir
  expect(api.calls).toHaveLength(asked)
})

test('las recetas se ven en tarjetas o en lista, y se recuerda', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  const card = page.getByRole('article').first()
  const tall = (await card.boundingBox())!.height
  await page.getByRole('button', { name: 'Ver en lista' }).click()
  await expect.poll(async () => (await card.boundingBox())!.height).toBeLessThan(tall / 2)
  await expect(page.getByRole('article')).toHaveCount(24)

  await page.reload()
  await expect(page.getByRole('button', { name: 'Ver en tarjetas' })).toBeVisible()
  await page.getByRole('button', { name: 'Favorita: Receta 2', exact: true }).click()
  await expect(page).toHaveURL('/recetas')
  await page.getByRole('link', { name: 'Receta 2', exact: true }).click()
  await expect(page).toHaveURL(recipePath(2))
})

test('por etiquetas se llega desde el menú y desde la ficha', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await page.getByRole('list', { name: 'Etiquetas' }).getByRole('link', { name: 'Horno' }).click()
  await expect(page).toHaveURL('/recetas?etiqueta=horno')
  await expect(page.getByRole('heading', { level: 1, name: 'Horno' })).toBeVisible()
  expect(api.calls).toContain('GET /recipes?tag=horno&page=1&per_page=24')

  const menu = page.getByRole('navigation', { name: 'Navegación principal' })
  await expect(menu.getByRole('link', { name: 'Horno' })).toHaveAttribute('aria-current', 'page')
  await expect(menu.getByRole('link', { name: 'Todas las recetas' })).toHaveAttribute('aria-current', 'false')
  // La que no lleva ninguna receta no está
  await expect(menu.getByRole('link', { name: 'Verano' })).toHaveCount(0)

  // Buscar es dentro de la etiqueta
  await page.getByRole('combobox', { name: 'Buscar recetas' }).fill('ajo')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/recetas?q=ajo&etiqueta=horno')
  await expect(page.getByText('3 recetas en Horno')).toBeVisible()
})

test('el buscador propone mientras se escribe y recuerda lo buscado', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/')
  const field = page.getByRole('combobox', { name: 'Buscar recetas' })
  const options = page.getByRole('option')
  await field.pressSequentially('rec', { delay: 20 })
  await expect(options).toHaveText([/^Receta 1\s*Receta$/, /^Receta 2\s*Receta$/, /^Receta 3\s*Receta$/])
  await expect(options.first().locator('mark')).toHaveText('Receta')
  // Se espera a que se deje de escribir
  expect(api.calls.filter((call) => call.startsWith('GET /recipes?q='))).toEqual(['GET /recipes?q=rec&per_page=15'])

  // Un ingrediente se busca, y se llega con el teclado
  await field.fill('azu')
  await expect(options).toHaveText([/^Azúcar\s*Ingrediente$/])
  await field.press('ArrowDown')
  await expect(options.first()).toHaveAttribute('aria-selected', 'true')
  await field.press('Enter')
  await expect(page).toHaveURL('/recetas?q=Az%C3%BAcar')
  await expect(options).toHaveCount(0)

  // Una etiqueta lleva a sus recetas
  await field.fill('hor')
  await page.getByRole('option', { name: 'Horno' }).click()
  await expect(page).toHaveURL('/recetas?etiqueta=horno')

  await field.click()
  await expect(options).toHaveText(['Azúcar'])
  await field.press('Escape')
  await expect(options).toHaveCount(0)
  await field.press('ArrowDown')
  await page.getByRole('button', { name: 'Olvidar' }).click()
  await field.click()
  await expect(options).toHaveCount(0)
})

test('lo que se busca sale resaltado en los títulos', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas?q=recetas')
  await expect(page.getByRole('article').first().locator('mark')).toHaveText('Receta')
  await expect(page.getByRole('link', { name: 'Receta 1', exact: true })).toBeVisible()
})

test('sin resultados se ofrece ver todas', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas?q=nada')
  await expect(page.getByText('No hay ninguna receta así')).toBeVisible()
  await page.getByRole('link', { name: 'Ver todas las recetas' }).click()
  await expect(page.getByRole('article')).toHaveCount(24)
})

test('sin red avisa, conserva lo cargado y se recupera sola', async ({ page, context }) => {
  const api = await mockApi(page)
  await page.goto('/recetas')
  await expect(page.getByRole('article')).toHaveCount(24)

  api.offline = true
  await context.setOffline(true)
  await expect(page.getByText('Sin conexión. Puedes leer las recetas que ya habías abierto.')).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(24)
  await page.getByRole('link', { name: 'Dulces' }).click()
  await expect(page.getByText('Ninguna receta guardada')).toBeVisible()
  await expect(page.getByText('Sin conexión solo están las recetas que ya habías abierto')).toBeVisible()

  api.offline = false
  await context.setOffline(false)
  await expect(page.getByRole('article')).toHaveCount(24)
  await expect(page.getByText('Sin conexión.')).toBeHidden()
})

test('el menú se minimiza, el tema y el idioma se eligen, y todo se recuerda', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  const menu = page.getByRole('navigation', { name: 'Navegación principal' })
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(272)
  await page.getByRole('button', { name: 'Minimizar el menú' }).click()
  await expect.poll(async () => (await menu.boundingBox())!.width).toBe(76)

  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await page.getByRole('button', { name: 'Oscura' }).click()
  await page.getByRole('button', { name: 'English' }).click()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'What shall we cook today, Ana?' })).toBeVisible()
  await expect(page.locator('.v-application')).toHaveClass(/v-theme--dark/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('button', { name: 'Expand the menu' })).toBeVisible()
})
