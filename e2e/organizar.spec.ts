import type { Page } from '@playwright/test'
import { expect, goOffline, mockApi, recipePath, test } from './api'

const names = (page: Page) => page.getByRole('main').getByRole('button', { name: /^Cambiar «/ })
const option = async (page: Page, entry: string, action: string) => {
  await page.getByRole('button', { name: `Opciones de «${entry}»` }).click()
  await page.getByRole('menuitem', { name: action }).click()
}
const menuOf = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' })

test('quien administra añade, cambia y elimina categorías', async ({ page }) => {
  const api = await mockApi(page, { admin: true })
  await page.goto('/')
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await page.getByRole('link', { name: 'Organizar el recetario' }).click()
  await expect(page).toHaveURL('/organizar')
  await expect(page).toHaveTitle('Organizar el recetario · Coquus')
  await expect(page.getByText('Cerrar sesión')).toBeHidden()

  await page.getByRole('button', { name: 'Añadir categoría' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Nombre')).toBeFocused()
  await page.keyboard.type('dulces')
  await page.keyboard.press('Enter')
  await expect(dialog.getByText('Ya existe con ese nombre.')).toBeVisible()
  await dialog.getByLabel('Nombre').fill('Panes')
  await dialog.getByText('Salsas').click()
  await dialog.getByRole('button', { name: 'Añadir' }).click()
  await expect(page.getByText('«Panes» ya está en la lista')).toBeVisible()
  await expect(names(page)).toHaveText(['Aperitivos', 'Primeros Platos', 'Dulces', 'Bebidas', 'Panes'])
  await expect(menuOf(page).getByRole('link', { name: 'Panes' })).toBeVisible()
  expect(api.changes.at(-1)).toBe('POST /categories {"name":"Panes","icon":"sauce","position":4}')

  // Con el nombre nuevo cambia la dirección de la categoría en el menú
  await names(page).filter({ hasText: 'Dulces' }).click()
  await expect(dialog.getByRole('radio', { name: 'Dulces' })).toBeChecked()
  await dialog.getByLabel('Nombre').fill('Postres')
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(menuOf(page).getByRole('link', { name: 'Postres' })).toHaveAttribute('href', /categoria=postres/)

  await option(page, 'Postres', 'Eliminar')
  await expect(page.getByText('Las 30 recetas que la tienen se quedarán sin categoría.')).toBeVisible()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click()
  await expect(names(page)).toHaveText(['Aperitivos', 'Primeros Platos', 'Bebidas', 'Panes'])
  // El foco se queda donde estaba, en la que ocupa su sitio
  await expect(page.getByRole('button', { name: 'Cambiar «Bebidas»' })).toBeFocused()
  await expect(menuOf(page).getByRole('link', { name: 'Postres' })).toHaveCount(0)
})

test('las categorías se ordenan con el teclado, desde su menú y arrastrándolas', async ({ page }) => {
  const api = await mockApi(page, { admin: true })
  await page.goto('/organizar')
  const handle = page.getByRole('button', { name: 'Mover «Bebidas»' })
  await handle.focus()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(names(page)).toHaveText(['Aperitivos', 'Bebidas', 'Primeros Platos', 'Dulces'])
  await expect(handle).toBeFocused()
  await expect(page.getByText('Ahora está en la posición 2 de 4')).toBeAttached()

  await option(page, 'Dulces', 'Subir')
  await expect(names(page)).toHaveText(['Aperitivos', 'Bebidas', 'Dulces', 'Primeros Platos'])

  const from = (await page.getByRole('button', { name: 'Mover «Primeros Platos»' }).boundingBox())!
  const to = (await page.getByRole('button', { name: 'Mover «Aperitivos»' }).boundingBox())!
  await page.mouse.move(from.x + 10, from.y + 15)
  await page.mouse.down()
  await page.mouse.move(from.x + 12, from.y - 20, { steps: 4 })
  await page.mouse.move(to.x + 10, to.y + 5, { steps: 12 })
  await page.mouse.up()
  const order = ['Primeros Platos', 'Aperitivos', 'Bebidas', 'Dulces']
  await expect(names(page)).toHaveText(order)
  // Es el orden que queda en el servidor, y el del menú
  await expect.poll(() => api.organized.categories.map(({ name }) => name)).toEqual(order)
  await page.reload()
  await expect(names(page)).toHaveText(order)
  await expect(menuOf(page).getByRole('link')).toContainText(['Inicio', 'Todas las recetas', 'Favoritas', ...order])
})

test('las etiquetas y las fuentes tienen cada una su dirección', async ({ page }) => {
  const api = await mockApi(page, { admin: true })
  await page.goto('/organizar')
  await page.getByRole('tab', { name: 'Etiquetas' }).click()
  await expect(page).toHaveURL('/organizar/etiquetas')
  await names(page).filter({ hasText: 'Horno' }).click()
  await expect(page.getByRole('dialog').getByLabel('Nombre')).toHaveValue('Horno')
  await page.getByRole('dialog').getByLabel('Nombre').fill('Al horno')
  await page.keyboard.press('Enter')
  await expect(names(page)).toHaveText(['Al horno', 'Verano'])
  await page.getByRole('main').getByRole('link', { name: '5 recetas' }).click()
  await expect(page).toHaveURL('/recetas?etiqueta=al-horno')
  await page.goBack()

  await page.getByRole('tab', { name: 'Fuentes' }).click()
  await expect(page.getByText('Persona · 3 recetas')).toBeVisible()
  await option(page, 'Un blog de cocina', 'Cambiar')
  await expect(page.getByLabel('Dirección web')).toHaveValue('https://example.org/')
  await page.getByRole('dialog').getByRole('button', { name: 'Libro' }).click()
  await page.getByRole('dialog').getByLabel('Nombre').fill('La cocina de siempre')
  await page.getByRole('dialog').getByLabel('Dirección web').fill('')
  await page.keyboard.press('Enter')
  await expect(names(page)).toHaveText(['La cocina de siempre', 'Tía Carmen'])
  expect(api.changes).toEqual([
    'PATCH /tags/t {"name":"Al horno"}',
    'PATCH /sources/w {"name":"La cocina de siempre","type":"book","url":null}',
  ])

  // Con muchas se puede buscar, sin mirar tildes ni mayúsculas
  for (let n = 1; n <= 10; n++)
    api.organized.sources.push({ ...api.organized.sources[0], id: `f${n}`, name: `Libro ${n}` })
  await page.reload()
  await page.getByRole('searchbox', { name: 'Buscar por el nombre' }).fill('TIA')
  await expect(names(page)).toHaveText(['Tía Carmen'])
})

test('sin conexión no se cambia nada, y al volver se puede seguir', async ({ page, context }) => {
  const api = await mockApi(page, { admin: true })
  await page.goto('/organizar')
  await expect(names(page)).toHaveCount(4)
  api.offline = true
  await context.setOffline(true)
  await expect(page.getByText('Sin conexión.')).toBeVisible()
  await expect(names(page)).toHaveCount(4)
  await expect(names(page).first()).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Añadir categoría' })).toBeDisabled()
  await expect(page.getByRole('button', { name: /^(Opciones de|Mover) «/ })).toHaveCount(0)
  api.offline = false
  await context.setOffline(false)
  await expect(page.getByRole('button', { name: 'Añadir categoría' })).toBeEnabled()

  // Abrirla sin conexión no lleva a ningún sitio: está en el servidor
  await page.goto(recipePath(1))
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await goOffline(page, api)
  await page.goto('/organizar')
  await expect(page).toHaveURL('/sin-conexion?ir=/organizar')
})

test('a quien no administra ni se le ofrece', async ({ page }) => {
  await mockApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
  await expect(page.getByText('Cerrar sesión')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Organizar el recetario' })).toHaveCount(0)
  await page.goto('/organizar/fuentes')
  await expect(page.getByRole('heading', { name: 'No puedes organizar el recetario' })).toBeVisible()
  await expect(names(page)).toHaveCount(0)
})
