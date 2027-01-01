import type { Page } from '@playwright/test'
import { expect, mockApi, recipePath, test } from './api'

const texts = (page: Page, list: 'Ingredientes' | 'Preparación') =>
  page
    .getByRole('region', { name: list })
    .getByRole('listitem')
    .evaluateAll((rows) => rows.map((row) => row.querySelector<HTMLInputElement>('input, textarea')!.value))
const save = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true }).click()
const line = (page: Page, n: number) => page.getByRole('textbox', { name: `Ingrediente ${n}`, exact: true })
const step = (page: Page, n: number) => page.getByRole('textbox', { name: `Paso ${n}`, exact: true })

/** Una receta nueva empieza por el título: hasta que toma el foco no se puede escribir en otro campo. */
async function openNew(page: Page) {
  await page.goto('/recetas/nueva')
  await expect(page.getByLabel('Título')).toBeFocused()
}

/** Pega un texto en el campo que tiene el foco. */
const paste = (page: Page, text: string) =>
  page.evaluate((value) => {
    const data = new DataTransfer()
    data.setData('text/plain', value)
    document.activeElement!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
    )
  }, text)

test('se escribe una receta nueva de corrido, sin soltar el teclado', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Añadir receta' }).click()
  await expect(page).toHaveTitle('Nueva receta · Coquus')
  await expect(page.getByLabel('Título')).toBeFocused()
  await page.keyboard.type('Bizcocho')

  await line(page, 1).fill('200 g de harina')
  await page.keyboard.press('Enter')
  await page.keyboard.type('2 huevos')
  await page.keyboard.press('Enter')
  // Con dos puntos al final es un grupo
  await page.keyboard.type('Para el almíbar:')
  await page.keyboard.press('Enter')
  await page.keyboard.type('sal y pimienta')
  await expect(page.getByRole('button', { name: 'Se entiende 200 g · Harina. Corregir' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Se entiende 2 · Huevo. Corregir' })).toBeVisible()
  await step(page, 1).fill('Mezclar.')
  await page.keyboard.press('Enter')
  await page.keyboard.type('Hornear.')

  await save(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Bizcocho' })).toBeVisible()
  await expect(page.getByText('Receta guardada')).toBeVisible()
  const [body] = api.bodies
  expect(body).toMatchObject({
    title: 'Bizcocho',
    ingredients: [
      { section: null, text: '200 g de harina', quantity: 200, unit_id: 'g', ingredient_id: 'harina' },
      { section: null, text: '2 huevos', quantity: 2, unit_id: null, ingredient_id: 'huevo' },
      { section: 'Para el almíbar', text: 'sal y pimienta', quantity: null },
    ],
    steps: [{ text: 'Mezclar.' }, { text: 'Hornear.' }],
  })
  // «Volver» no pasa otra vez por el editor
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page).toHaveURL('/recetas')
})

test('el título toma el foco una sola vez: no se lo quita a otro campo', async ({ page }) => {
  await mockApi(page)
  // En cuanto lo toma se pasa al primer ingrediente, como quien escribe deprisa en un equipo lento
  await page.addInitScript(() => {
    document.addEventListener(
      'focusin',
      () =>
        queueMicrotask(() =>
          // Sin desplazar la página: el título sigue a la vista
          document.querySelector<HTMLElement>('[data-key] input, [data-key] textarea')?.focus({ preventScroll: true }),
        ),
      { once: true },
    )
  })
  await page.goto('/recetas/nueva')
  await expect(line(page, 1)).toBeFocused()
  // Lo que se comprueba es que no pase nada después
  await page.waitForTimeout(400)
  await expect(line(page, 1)).toBeFocused()
})

test('se cambia una receta sin tocar lo demás', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await page.getByRole('link', { name: 'Editar' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('Tarta de manzana 1')
  expect(await texts(page, 'Ingredientes')).toEqual([
    ...['Masa', '200 gr. de harina', '1 huevo', 'Relleno', '2 ó 3 manzanas', 'Canela'],
  ])
  await line(page, 3).fill('3 huevos')
  await page.keyboard.press('Control+s')
  await expect(page.getByRole('checkbox', { name: '3 huevos' })).toBeVisible()
  await expect(page).toHaveURL(recipePath(1))

  expect(api.bodies).toHaveLength(1)
  expect(api.bodies[0]).toMatchObject({
    ...{ version: 1, title: 'Tarta de manzana 1', servings: 4, prep_minutes: 30, difficulty: 'easy', tags: ['Horno'] },
    ingredients: [
      { id: 'ingrediente-0', section: 'Masa', text: '200 gr. de harina', quantity: 200 },
      { id: 'ingrediente-1', section: 'Masa', text: '3 huevos', quantity: 3, ingredient_id: 'huevo' },
      { id: 'ingrediente-2', section: 'Relleno' },
      { id: 'ingrediente-3', section: 'Relleno' },
    ],
    steps: [{ id: 'paso-0' }, { id: 'paso-1' }, { id: 'paso-2' }],
  })
  // Se vuelve a la ficha de la que se venía: el historial no se alarga
  expect(await page.evaluate(() => (window.history.state as { forward: string }).forward)).toContain('/editar')
})

test('las filas se mueven arrastrando, con las flechas y desde su menú', async ({ page }) => {
  await mockApi(page)
  await page.goto(`${recipePath(1)}/editar`)
  await expect(page.getByLabel('Título')).toBeVisible()
  const handle = (name: string) => page.getByRole('button', { name: `Mover «${name}»` })

  await handle('Paso 3').focus()
  await page.keyboard.press('ArrowUp')
  await expect(page.getByText('Ahora está en la posición 2 de 3')).toBeAttached()
  await expect(handle('Paso 2')).toBeFocused()
  expect((await texts(page, 'Preparación'))[1]).toBe('Hornear 40 minutos.')

  await page.getByRole('button', { name: 'Opciones de «Canela»' }).click()
  await page.getByRole('menuitem', { name: 'Subir' }).click()
  expect((await texts(page, 'Ingredientes')).slice(4)).toEqual(['Canela', '2 ó 3 manzanas'])

  // Al cruzar una cabecera, la línea cambia de grupo
  await handle('1 huevo').scrollIntoViewIfNeeded()
  const from = (await handle('1 huevo').boundingBox())!
  const to = (await handle('Canela').boundingBox())!
  await page.mouse.move(from.x + 10, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y + 30, { steps: 4 })
  await page.mouse.move(to.x + 10, to.y + 30, { steps: 12 })
  await page.mouse.up()
  await expect
    .poll(() => texts(page, 'Ingredientes'))
    .toEqual([...['Masa', '200 gr. de harina', 'Relleno', 'Canela', '1 huevo', '2 ó 3 manzanas']])
})

test('se pega una lista entera, en el diálogo o en una línea', async ({ page }) => {
  await mockApi(page)
  await openNew(page)
  await page.getByRole('button', { name: 'Pegar una lista' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Lista de ingredientes').fill('Para 6 personas\nMasa:\n- 200 g de harina\n- 2 huevos')
  await dialog.getByRole('button', { name: 'Añadir' }).click()
  await expect(dialog).toBeHidden()
  expect(await texts(page, 'Ingredientes')).toEqual(['Masa', '200 g de harina', '2 huevos'])
  await expect(page.getByLabel('Raciones')).toHaveValue('6')

  await line(page, 3).focus()
  await paste(page, 'Relleno:\n3 kg de manzanas\ncanela')
  await expect
    .poll(() => texts(page, 'Ingredientes'))
    .toEqual(['Masa', '200 g de harina', '2 huevos', 'Relleno', '3 kg de manzanas', 'canela'])
  await step(page, 1).focus()
  await paste(page, '1. Mezclar.\n2) Hornear 10-15 minutos.\n\n• Servir.')
  await expect.poll(() => texts(page, 'Preparación')).toEqual(['Mezclar.', 'Hornear 10-15 minutos.', 'Servir.'])
})

test('se corrige lo entendido y se añade lo que falta en los catálogos', async ({ page }) => {
  const api = await mockApi(page)
  await openNew(page)
  await page.getByLabel('Título').fill('Croquetas')
  await line(page, 1).fill('200 g de setas')
  await line(page, 1).blur()
  await page.getByRole('button', { name: 'Se entiende 200 g. Corregir' }).click()
  await page.getByRole('textbox', { name: 'Cantidad' }).fill('1/4')
  await page.getByRole('combobox', { name: 'Unidad' }).fill('kil')
  await page.getByRole('option', { name: 'kilo' }).click()
  await page.getByRole('combobox', { name: 'Ingrediente', exact: true }).fill('setas')
  await page.getByRole('option', { name: 'Añadir «setas»' }).click()
  await page.getByRole('button', { name: 'Listo' }).click()
  await expect(page.getByRole('button', { name: 'Se entiende 0,25 kg · Setas. Corregir' })).toBeVisible()

  // Sin distinguir tildes
  await page.getByRole('combobox', { name: 'De quién o de dónde es' }).fill('tia')
  await expect(page.getByRole('option', { name: 'Tía Carmen' })).toBeVisible()
  await page.getByRole('combobox', { name: 'De quién o de dónde es' }).fill('https://www.example.org/croquetas')
  await page.getByRole('option', { name: 'Añadir «https' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Nombre')).toHaveValue('example.org')
  await dialog.getByRole('button', { name: 'Añadir' }).click()
  await expect(dialog).toBeHidden()

  await page.getByRole('combobox', { name: 'Etiquetas' }).fill('Tapas')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Fácil' }).click()
  await save(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Croquetas' })).toBeVisible()
  expect(api.bodies[0]).toMatchObject({
    ...{ source_id: 'nuevo-example.org', tags: ['Tapas'], difficulty: 'easy' },
    ingredients: [{ text: '200 g de setas', quantity: 0.25, unit_id: 'kg', ingredient_id: 'nuevo-Setas' }],
  })
})

test('los errores salen junto a su campo y se van al corregirlo', async ({ page }) => {
  const api = await mockApi(page)
  await openNew(page)
  await line(page, 1).fill('2 huevos')
  await save(page)
  await expect(page.getByText('Ponle un título a la receta.')).toBeVisible()
  await expect(page.getByLabel('Título')).toBeFocused()
  expect(api.bodies).toHaveLength(0)

  await page.getByLabel('Título').fill('Tortilla')
  await expect(page.getByText('Ponle un título a la receta.')).toBeHidden()
  // La fila en blanco no se envía: el error de la línea 1 es el de la segunda fila
  await page.getByRole('button', { name: 'Grupo', exact: true }).click()
  await page.getByRole('button', { name: 'Ingrediente', exact: true }).click()
  await page.keyboard.type('patatas')
  const errors = { 'ingredients.1.text': ['Esa línea no vale.'] }
  api.refuse = { status: 422, body: { code: 'validation_failed', detail: 'No vale', errors } }
  await save(page)
  await expect(page.getByText('Esa línea no vale.')).toBeVisible()
  await expect(line(page, 3)).toBeFocused()
  await page.keyboard.type(' nuevas')
  await expect(page.getByText('Esa línea no vale.')).toBeHidden()

  // También los de lo que se ha entendido de la línea
  const unit = { 'ingredients.0.unit_id': ['Esa unidad ya no existe.'], source_id: ['Esa fuente ya no existe.'] }
  api.refuse = { status: 422, body: { code: 'validation_failed', detail: 'No vale', errors: unit } }
  await save(page)
  await expect(page.getByText('Esa unidad ya no existe.')).toBeVisible()
  await expect(page.getByText('Esa fuente ya no existe.')).toBeVisible()
})

test('avisa antes de perder lo escrito', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Añadir receta' }).click()
  // Sin haber escrito nada no se pregunta
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page).toHaveURL('/recetas')

  await page.getByRole('link', { name: 'Añadir receta' }).click()
  await page.getByLabel('Título').fill('A medias')
  await expect(page.getByText('Cambios sin guardar')).toBeVisible()
  await page.goBack()
  const dialog = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' })
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page).toHaveURL('/recetas/nueva')
  await expect(page.getByLabel('Título')).toHaveValue('A medias')

  await page.getByRole('button', { name: 'Cancelar' }).click()
  await dialog.getByRole('button', { name: 'Salir sin guardar' }).click()
  await expect(page).toHaveURL('/recetas')
  await page.getByRole('link', { name: 'Añadir receta' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('')
})

test('cerrar la sesión también pregunta, y no deja borradores a quien entre después', async ({ page }) => {
  const api = await mockApi(page)
  await openNew(page)
  await page.getByLabel('Título').fill('A medias')
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage))).toContain('recetas.draft.new')
  const logout = async () => {
    await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
    await page.getByText('Cerrar sesión').click()
  }
  await logout()
  const dialog = page.getByRole('alertdialog', { name: '¿Salir sin guardar?' })
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('A medias')
  expect(api.calls).not.toContain('DELETE /me/devices/current')

  // Otro borrador, de una pestaña que se cerró sin avisar
  await page.evaluate(() => localStorage.setItem('recetas.draft.otra', '{}'))
  await logout()
  await dialog.getByRole('button', { name: 'Salir sin guardar' }).click()
  await expect(page.getByRole('heading', { name: 'Hasta luego' })).toBeVisible()
  await page.goto('/')
  expect((await page.evaluate(() => Object.keys(localStorage))).filter((key) => key.includes('draft'))).toEqual([])
})

test('lo que dejó a medias otra cuenta en este navegador no se recupera', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas/nueva')
  await page.getByLabel('Título').fill('Borrador de quien estuvo antes')
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage))).toContain('recetas.draft.new')
  // Su sesión acabó sin pasar por «Salir», y quien entra ahora cae directamente en el editor
  await page.evaluate(() => localStorage.setItem('recetas.owner', 'otra-cuenta'))
  page.on('dialog', (dialog) => void dialog.accept())
  await page.reload()
  await expect(page.getByLabel('Título')).toHaveValue('')
  await expect(page.getByText('Hemos recuperado lo que dejaste a medias.')).toHaveCount(0)
})

test('recupera lo que quedó a medias al cerrarse la pestaña', async ({ page }) => {
  await mockApi(page)
  await page.goto(`${recipePath(1)}/editar`)
  await page.getByLabel('Título').fill('Tarta a medias')
  page.on('dialog', (dialog) => void dialog.accept())
  await page.reload()
  await expect(page.getByText('Hemos recuperado lo que dejaste a medias.')).toBeVisible()
  await expect(page.getByLabel('Título')).toHaveValue('Tarta a medias')
  await page.getByRole('button', { name: 'Descartarlo' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('Tarta de manzana 1')
  await expect(page.getByText('Cambios sin guardar')).toBeHidden()
})

test('si otra persona la ha cambiado, pregunta antes de pisar sus cambios', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  await page.getByRole('link', { name: 'Editar' }).click()
  await page.getByLabel('Título').fill('La mía')
  const id = recipePath(1).split('/').at(-1)!
  // La otra versión no tiene la primera línea
  const theirs = await page.evaluate(
    async (url) => ((await (await fetch(url)).json()) as { data: never }).data,
    `http://api.localhost:8099/api/v1/recipes/${id}`,
  )
  const lines = (theirs as { ingredients: object[] }).ingredients.slice(1)
  api.recipes.set(id, { ...(theirs as object), title: 'La suya', version: 5, ingredients: lines } as never)

  await save(page)
  const dialog = page.getByRole('alertdialog', { name: 'La receta ha cambiado mientras la editabas' })
  await dialog.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('La mía')
  expect(api.recipes.get(id)!.title).toBe('La suya')

  await save(page)
  await dialog.getByRole('button', { name: 'Guardar los míos' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'La mía' })).toBeVisible()
  expect(api.bodies.at(-1)).toMatchObject({ version: 5, title: 'La mía' })
  // La línea que la otra persona quitó se crea de nuevo
  expect(api.bodies.at(-1)!.ingredients![0]).not.toHaveProperty('id')
  expect(api.bodies.at(-1)!.ingredients![1]).toHaveProperty('id', 'ingrediente-1')
})

test('si la respuesta se pierde al crear, guardar otra vez no la duplica', async ({ page }) => {
  const api = await mockApi(page)
  await openNew(page)
  await page.getByLabel('Título').fill('Gazpacho')
  api.loseAnswer = true
  await save(page)
  await expect(page.getByText('Comprueba la conexión y vuelve a intentarlo.')).toBeVisible()
  await expect(page.getByLabel('Título')).toHaveValue('Gazpacho')
  await save(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Gazpacho' })).toBeVisible()
  expect(api.recipes.size).toBe(1)
})

test('se elimina con confirmación y se puede deshacer', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto('/recetas?q=receta')
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  await page.getByRole('button', { name: 'Más opciones' }).click()
  await page.getByRole('menuitem', { name: 'Eliminar' }).click()
  const dialog = page.getByRole('alertdialog', { name: '¿Eliminar «Tarta de manzana 1»?' })
  await dialog.getByRole('button', { name: 'Eliminar' }).click()
  await expect(page).toHaveURL('/recetas?q=receta')
  await expect(page.getByText('«Tarta de manzana 1» se ha eliminado')).toBeVisible()
  expect(api.recipes.get(recipePath(1).split('/').at(-1)!)).toBeNull()

  // Si falla, se puede volver a intentar
  api.offline = true
  await page.getByRole('button', { name: 'Deshacer' }).click()
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
  api.offline = false
  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
})

test('la receta de otra persona no se cambia, pero se puede duplicar', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(2))
  await expect(page.getByRole('button', { name: 'Cocinar' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Editar' })).toBeHidden()
  await page.goto(`${recipePath(2)}/editar`)
  await expect(page.getByText('No puedes cambiar esta receta')).toBeVisible()
  await page.getByRole('button', { name: 'Duplicar' }).click()
  await expect(page.getByLabel('Título')).toHaveValue('Copia de Tarta de manzana 2')
  await save(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Copia de Tarta de manzana 2' })).toBeVisible()
  await expect(page).not.toHaveURL(recipePath(2))
  // Es otra receta: ni sus líneas ni sus pasos son los de la original
  for (const row of [...api.bodies[0].ingredients!, ...api.bodies[0].steps!]) expect(row).not.toHaveProperty('id')
  expect(api.bodies[0].ingredients).toHaveLength(4)
})
