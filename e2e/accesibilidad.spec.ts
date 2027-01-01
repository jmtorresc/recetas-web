import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, goOffline, mockApi, recipeId, recipePath, test } from './api'

// Cada prueba revisa muchas pantallas: con el equipo ocupado no caben en el tiempo de las demás
test.describe.configure({ timeout: 60_000 })

/** WCAG 2.2 AA con axe, en claro y en oscuro. */
async function check(page: Page, where: string) {
  await page.waitForLoadState('networkidle')
  // Vuetify abre los paneles con animaciones de JavaScript, que no siguen a `reducedMotion`
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((item) => item.playState !== 'running' || item.effect?.getTiming().iterations === Infinity),
  )
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
    .analyze()
  const found = violations.map(
    ({ id, nodes }) => `${id}: ${nodes.map((node) => `${node.html.slice(0, 160)} ${node.failureSummary}`).join(' | ')}`,
  )
  expect(found, where).toEqual([])
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`las pantallas cumplen WCAG 2.2 AA (${colorScheme})`, async ({ page, isMobile }) => {
    // Sin animaciones: axe mide los colores tal como quedan
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const api = await mockApi(page, { signedIn: false })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible()
    await check(page, 'bienvenida')

    api.signedIn = true
    await page.getByRole('button', { name: 'Entrar' }).click()
    await expect(page.getByRole('search')).toBeVisible()
    await expect(page.getByRole('article')).toHaveCount(12)
    await check(page, 'inicio')

    await page.goto('/recetas')
    await expect(page.getByRole('article')).toHaveCount(24)
    await check(page, 'recetario')
    await page.getByRole('button', { name: 'Ver en lista' }).click()
    await check(page, 'recetario en lista')
    await page.getByRole('combobox', { name: 'Buscar recetas' }).fill('rec')
    await expect(page.getByRole('option')).toHaveCount(3)
    await page.keyboard.press('ArrowDown')
    await check(page, 'sugerencias del buscador')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
    await expect(page.getByText('Cerrar sesión')).toBeVisible()
    await check(page, 'menú de la cuenta')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('button', { name: 'Tu cuenta y ajustes' })).toBeFocused()

    if (isMobile) {
      await page.getByRole('button', { name: 'Categorías' }).click()
      await expect(page.getByRole('link', { name: 'Dulces' })).toBeInViewport()
      await check(page, 'cajón de categorías')
    }

    await page.goto('/recetas?favoritas=1')
    await expect(page.getByText('Aún no tienes favoritas')).toBeVisible()
    await check(page, 'sin favoritas')

    const comeBack = await goOffline(page, api)
    await page.goto('/sin-conexion')
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await check(page, 'sin conexión')
    await comeBack()

    await page.goto('/no-existe')
    await expect(page.getByRole('heading', { name: 'Este plato no está en la carta' })).toBeVisible()
    await check(page, 'página que no existe')
  })

  test(`la ficha cumple WCAG 2.2 AA (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const api = await mockApi(page)
    await page.goto(recipePath(3))
    await page.getByRole('radio', { name: '4 estrellas' }).click({ force: true })
    await page.getByRole('button', { name: /^Favorita/ }).click()
    await page.getByRole('button', { name: 'Cocinada hoy' }).click()
    await expect(page.getByText('1 vez')).toBeVisible()
    await page.getByRole('button', { name: 'Añadir una nota' }).click()
    await check(page, 'escribir una nota')
    await page.getByRole('textbox', { name: 'Tus notas' }).fill('Con menos azúcar.')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Cambiar tus notas' })).toBeVisible()
    await check(page, 'ficha con todo apuntado')
    expect(api.personal.get(recipeId(3))).toEqual({ is_favorite: true, rating: 4, notes: 'Con menos azúcar.' })

    await page.goto(recipePath(1))
    await page.getByRole('button', { name: 'Una ración más' }).click()
    await page.getByRole('checkbox').first().check()
    await page.getByRole('button', { name: 'Paso 1 hecho' }).click()
    await check(page, 'ficha')

    await page.getByRole('button', { name: 'Cocinar' }).click()
    await expect(page.getByText('Paso 2 de 3')).toBeVisible()
    await check(page, 'modo cocina')

    await page.goto(recipePath(4))
    await expect(page.getByRole('button', { name: 'Ampliar la foto: La tarta entera' })).toBeVisible()
    await check(page, 'ficha con fotos')
    await page.getByRole('button', { name: 'Ampliar la foto: Un trozo' }).click()
    await expect(page.getByRole('dialog').getByText('Foto 3 de 3')).toBeVisible()
    await check(page, 'visor de fotos')
  })

  test(`lo que se lee sin conexión cumple WCAG 2.2 AA (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const api = await mockApi(page)
    api.personal.set(recipeId(3), { is_favorite: true, rating: 4, notes: 'Con menos azúcar.' })
    api.cooked.set(recipeId(3), ['2026-11-02'])
    for (const index of [1, 3]) {
      await page.goto(recipePath(index))
      await expect(page.getByRole('heading', { level: 1, name: `Tarta de manzana ${index}` })).toBeVisible()
    }
    await page.waitForLoadState('networkidle')

    const comeBack = await goOffline(page, api)
    await page.goto(recipePath(3))
    await expect(page.getByText('Sin conexión.')).toBeVisible()
    await check(page, 'ficha guardada')
    await page.goto('/recetas')
    await expect(page.getByText('2 recetas guardadas en este dispositivo')).toBeVisible()
    await check(page, 'recetario guardado')
    await page.getByRole('button', { name: 'Tu cuenta y ajustes' }).click()
    await expect(page.getByText('Hace falta conexión')).toBeVisible()
    await check(page, 'menú de la cuenta sin conexión')
    await page.keyboard.press('Escape')
    await page.goto(recipePath(2))
    await expect(page.getByText('Esta receta no está guardada en este dispositivo.')).toBeVisible()
    await check(page, 'receta sin guardar')

    await page.goto(recipePath(3))
    await expect(page.getByText('Sin conexión.')).toBeVisible()
    await comeBack()
    await expect(page.getByRole('button', { name: 'Conectar' })).toBeVisible()
    await check(page, 'aviso de que ya hay conexión')
  })

  test(`organizar el recetario cumple WCAG 2.2 AA (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const api = await mockApi(page, { admin: true })
    await page.goto('/organizar')
    await expect(page.getByRole('button', { name: 'Cambiar «Dulces»' })).toBeVisible()
    await check(page, 'categorías')
    await page.getByRole('button', { name: 'Opciones de «Dulces»' }).click()
    await expect(page.getByRole('menuitem', { name: 'Subir' })).toBeVisible()
    await check(page, 'menú de una categoría')
    await page.getByRole('menuitem', { name: 'Cambiar' }).click()
    await expect(page.getByRole('dialog').getByLabel('Nombre')).toBeFocused()
    await page.getByRole('dialog').getByLabel('Nombre').fill('bebidas')
    await page.getByRole('dialog').getByRole('button', { name: 'Guardar' }).click()
    await expect(page.getByText('Ya existe con ese nombre.')).toBeVisible()
    await check(page, 'cambiar una categoría, con un error')

    await page.goto('/organizar/etiquetas')
    await expect(page.getByRole('button', { name: 'Cambiar «Horno»' })).toBeVisible()
    await check(page, 'etiquetas')
    for (let n = 1; n <= 10; n++)
      api.organized.sources.push({ id: `f${n}`, name: `Libro ${n}`, type: 'book', url: null, description: null })
    await page.goto('/organizar/fuentes')
    await expect(page.getByRole('searchbox', { name: 'Buscar por el nombre' })).toBeVisible()
    await check(page, 'fuentes')
    await page.getByRole('button', { name: 'Añadir fuente' }).click()
    await expect(page.getByRole('dialog').getByLabel('Nombre')).toBeFocused()
    await check(page, 'añadir una fuente')

    api.admin = false
    await page.goto('/organizar')
    await expect(page.getByText('No puedes organizar el recetario')).toBeVisible()
    await check(page, 'sin permiso para organizar')
  })

  test(`el editor cumple WCAG 2.2 AA (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    const api = await mockApi(page)
    // El editor entero a la vista: si no, axe mide lo que la barra de guardar tapa en ese momento
    await page.setViewportSize({ width: page.viewportSize()!.width, height: 3500 })
    await page.goto('/recetas/nueva')
    await page.getByRole('button', { name: 'Guardar', exact: true }).click()
    await expect(page.getByText('Ponle un título a la receta.')).toBeVisible()
    await check(page, 'receta nueva con un error')

    await page.getByRole('button', { name: 'Pegar una lista' }).click()
    await expect(page.getByRole('dialog').getByLabel('Lista de ingredientes')).toBeFocused()
    await check(page, 'pegar una lista')

    await page.goto(`${recipePath(1)}/editar`)
    await page
      .getByRole('button', { name: /^Se entiende/ })
      .first()
      .click()
    await expect(page.getByRole('textbox', { name: 'Cantidad' })).toBeVisible()
    await page.getByRole('button', { name: 'Fácil' }).click()
    await check(page, 'editar una receta')

    await page.getByRole('button', { name: 'Opciones de «Canela»' }).click()
    await expect(page.getByRole('menuitem', { name: 'Subir' })).toBeVisible()
    await check(page, 'menú de una línea')
    await page.keyboard.press('Escape')

    await page.goto(`${recipePath(4)}/editar`)
    api.refusePhoto = { status: 500, body: {} }
    await page
      .locator('input[type=file]')
      .setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('a') })
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await check(page, 'editar las fotos')
    await page.getByRole('button', { name: 'Opciones de «Foto 2»' }).click()
    await expect(page.getByRole('menuitem', { name: 'Usar como portada' })).toBeVisible()
    await check(page, 'menú de una foto')
    await page.keyboard.press('Escape')

    await page.getByRole('combobox', { name: 'De quién o de dónde es' }).fill('Abuela')
    await page.getByRole('option', { name: 'Añadir «Abuela»' }).click()
    await expect(page.getByRole('dialog').getByLabel('Nombre')).toHaveValue('Abuela')
    await check(page, 'añadir una fuente')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()

    page.on('dialog', (dialog) => void dialog.accept())
    await page.goto(recipePath(1))
    await page.getByRole('button', { name: 'Más opciones' }).click()
    await expect(page.getByRole('menuitem', { name: 'Duplicar' })).toBeVisible()
    await check(page, 'menú de la ficha')
    await page.getByRole('menuitem', { name: 'Eliminar' }).click()
    await expect(page.getByRole('alertdialog')).toBeVisible()
    await check(page, 'confirmar que se elimina')
    await page.getByRole('alertdialog').getByRole('button', { name: 'Eliminar' }).click()
    await expect(page.getByRole('button', { name: 'Deshacer' })).toBeVisible()
    await check(page, 'eliminada')
  })
}

test('con el teclado se salta al contenido', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sin teclado')
  await mockApi(page)
  await page.goto('/recetas')
  await expect(page.getByRole('article').first()).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Ir al contenido' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#contenido')).toBeFocused()
})
