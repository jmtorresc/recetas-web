import type { Page } from '@playwright/test'
import { expect, mockApi, photos, recipePath, test } from './api'

const file = (name: string, mimeType = 'image/png') => ({ name, mimeType, buffer: Buffer.from(name) })
const pick = async (page: Page, ...files: ReturnType<typeof file>[]) => {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Añadir fotos' }).click()
  await (await chooser).setFiles(files)
}
const tiles = (page: Page) => page.getByRole('region', { name: 'Fotos' }).getByRole('listitem')
const save = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true }).click()
const edit = async (page: Page, index: number) => {
  await page.goto(`${recipePath(index)}/editar`)
  await expect(page.getByLabel('Título')).toBeVisible()
}

test('se añaden fotos a una receta y se ven en la ficha y en el recetario', async ({ page }) => {
  const api = await mockApi(page)
  await page.goto(recipePath(1))
  // La ficha de una receta sin fotos propone añadirlas
  await page.getByRole('link', { name: 'Añadir fotos' }).click()

  let release = () => {}
  api.holdPhotos = new Promise((resolve) => (release = resolve))
  await pick(page, file('uno.png'), file('dos.jpg', 'image/jpeg'))
  await expect(tiles(page)).toHaveCount(2)
  await expect(page.getByRole('progressbar', { name: 'Subiendo «Foto 1»' })).toBeVisible()
  await expect(page.getByText('Cambios sin guardar')).toBeVisible()
  // Se puede guardar ya: espera a que terminen
  await page.getByRole('textbox', { name: 'Qué se ve en «Foto 1»' }).fill('Recién hecha')
  await save(page)
  expect(api.bodies).toHaveLength(0)
  release()

  await expect(page.getByRole('button', { name: 'Ampliar la foto: Recién hecha' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Ampliar la foto 2' })).toBeVisible()
  expect(api.bodies[0].images).toEqual([
    { id: 'subida-1', alt: 'Recién hecha' },
    { id: 'subida-2', alt: null },
  ])
  await page.goto('/recetas')
  await expect(page.getByRole('article').nth(3).locator('img')).toBeVisible()
  await expect(page.getByRole('article').nth(0).locator('img')).toHaveCount(0)
})

test('se cambian la portada y el orden, y se quitan', async ({ page }) => {
  const api = await mockApi(page)
  await edit(page, 4)
  const alt = (n: number) => page.getByRole('textbox', { name: `Qué se ve en «Foto ${n}»` })
  await expect(alt(3)).toHaveValue('Un trozo')
  await expect(tiles(page).first().getByText('Portada')).toBeVisible()

  await page.getByRole('button', { name: 'Opciones de «Foto 3»' }).click()
  await page.getByRole('menuitem', { name: 'Usar como portada' }).click()
  await expect(alt(1)).toHaveValue('Un trozo')

  await page.getByRole('button', { name: 'Mover «Foto 1»' }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.getByText('Ahora está en la posición 2 de 3')).toBeAttached()
  await expect(alt(1)).toHaveValue('La tarta entera')

  // Arrastrándola, vuelve a ser la primera
  const from = (await page.getByRole('button', { name: 'Mover «Foto 2»' }).boundingBox())!
  const to = (await tiles(page).first().boundingBox())!
  await page.mouse.move(from.x + 20, from.y + 20)
  await page.mouse.down()
  await page.mouse.move(from.x, from.y + 24, { steps: 4 })
  await page.mouse.move(to.x + 20, to.y + 60, { steps: 12 })
  await page.mouse.up()
  await expect(alt(1)).toHaveValue('Un trozo')

  await page.getByRole('button', { name: 'Opciones de «Foto 2»' }).click()
  await page.getByRole('menuitem', { name: 'Quitar' }).click()
  await expect(tiles(page)).toHaveCount(2)
  await save(page)
  await expect(page.getByRole('button', { name: 'Ampliar la foto: Un trozo' })).toBeVisible()
  expect(api.bodies[0].images).toEqual([
    { id: photos[2].id, alt: 'Un trozo' },
    { id: photos[1].id, alt: null },
  ])
})

test('si una foto falla se reintenta o se quita, y sin eso no se guarda', async ({ page }) => {
  const api = await mockApi(page)
  await edit(page, 1)
  const errors = { file: ['La foto es demasiado grande.'] }
  api.refusePhoto = { status: 422, body: { code: 'validation_failed', detail: 'No vale', errors } }
  await pick(page, file('uno.png'), file('dos.png'))
  await expect(tiles(page).first().getByText('La foto es demasiado grande.')).toBeVisible()
  await save(page)
  await expect(page.getByText('Hay fotos sin subir.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeFocused()
  expect(api.bodies).toHaveLength(0)

  await page.getByRole('button', { name: 'Reintentar' }).click()
  await expect(page.getByRole('button', { name: 'Reintentar' })).toBeHidden()
  await save(page)
  await expect(page.getByRole('button', { name: 'Ampliar la foto 1' })).toBeVisible()
  expect(api.bodies[0].images).toHaveLength(2)
})

test('lo que no es una foto y lo que no cabe se dice al elegirlo', async ({ page }) => {
  const api = await mockApi(page)
  await edit(page, 4)
  await pick(page, file('lista.pdf', 'application/pdf'))
  await expect(page.getByRole('alert').getByText('«lista.pdf» no se puede añadir')).toBeVisible()
  await expect(tiles(page)).toHaveCount(3)

  await pick(page, ...Array.from({ length: 18 }, (_, index) => file(`${index}.png`)))
  await expect(tiles(page)).toHaveCount(20)
  await expect(page.getByRole('alert')).toHaveText('En una receta caben 20 fotos.')
  await expect.poll(() => api.uploaded.length).toBe(17)
})

test('se pueden soltar en cualquier parte del editor', async ({ page }) => {
  await mockApi(page)
  await edit(page, 1)
  const drag = (type: 'dragover' | 'drop', name: string, mime: string) =>
    page.evaluate(
      ([event, fileName, fileType]) => {
        const dataTransfer = new DataTransfer()
        dataTransfer.items.add(new File(['x'], fileName, { type: fileType }))
        const sent = new DragEvent(event, { dataTransfer, bubbles: true, cancelable: true })
        document.querySelector('h1')!.dispatchEvent(sent)
        return sent.defaultPrevented
      },
      [type, name, mime] as const,
    )
  // Sin parar el gesto, el navegador dejaría la página para abrir la foto
  expect(await drag('dragover', 'uno.png', 'image/png')).toBe(true)
  await expect(page.getByText('Suelta aquí las fotos')).toBeVisible()
  expect(await drag('drop', 'uno.png', 'image/png')).toBe(true)
  await expect(page.getByText('Suelta aquí las fotos')).toBeHidden()
  await expect(tiles(page)).toHaveCount(1)
})

test('una foto ya subida se conserva si la pestaña se cierra', async ({ page }) => {
  const api = await mockApi(page)
  await edit(page, 1)
  await pick(page, file('uno.png'))
  await expect.poll(() => api.uploaded.length).toBe(1)
  await expect(page.getByRole('progressbar', { name: 'Subiendo' })).toHaveCount(0)
  page.on('dialog', (dialog) => void dialog.accept())
  await page.reload()
  await expect(page.getByText('Hemos recuperado lo que dejaste a medias.')).toBeVisible()
  await expect(tiles(page)).toHaveCount(1)
  await page.getByRole('button', { name: 'Descartarlo' }).click()
  await expect(tiles(page)).toHaveCount(0)
})

test('las fotos se ven a pantalla completa, y «atrás» las cierra', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Receta 4' }).click()
  const cover = page.getByRole('button', { name: 'Ampliar la foto: La tarta entera' })
  await cover.click()
  const dialog = page.getByRole('dialog', { name: 'Fotos de «Tarta de manzana 4»' })
  await expect(dialog.getByText('Foto 1 de 3')).toBeVisible()
  await expect(dialog.getByRole('img', { name: 'La tarta entera' })).toBeInViewport({ ratio: 0.9 })
  await expect(dialog.getByRole('button', { name: 'Foto anterior' })).toBeDisabled()

  await dialog.getByRole('button', { name: 'Foto siguiente' }).click()
  await page.keyboard.press('ArrowRight')
  await expect(dialog.getByText('Foto 3 de 3')).toBeVisible()
  await expect(dialog.getByRole('img', { name: 'Un trozo' })).toBeInViewport({ ratio: 0.9 })
  await expect(page).toHaveURL(/foto=3$/)
  // Al recargar se sigue en la misma
  await page.reload()
  await expect(dialog.getByRole('img', { name: 'Un trozo' })).toBeInViewport({ ratio: 0.9 })

  await page.goBack()
  await expect(dialog).toBeHidden()
  await expect(page).toHaveURL(recipePath(4))
  await page.getByRole('button', { name: 'Ampliar la foto 2' }).click()
  await expect(dialog.getByRole('img', { name: 'Foto 2 de 3' })).toBeInViewport({ ratio: 0.9 })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByRole('button', { name: 'Ampliar la foto 2' })).toBeFocused()
})

test('si la foto no llega se ve la portada dibujada', async ({ page }) => {
  const api = await mockApi(page)
  api.brokenPhotos = true
  await page.goto('/recetas')
  await expect(page.getByRole('article').nth(3).locator('svg.cover')).toBeVisible()
  await expect(page.locator('article img')).toHaveCount(0)
})
