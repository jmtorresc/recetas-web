import { API, expect, mockApi, recipePath, test } from './api'
import type { Page } from '@playwright/test'

/** Apunta cada animación del cambio de pantalla y si la foto de la receta pasaba de una a otra. */
async function record(page: Page): Promise<() => Promise<boolean[]>> {
  await page.addInitScript(() => {
    const seen: boolean[] = []
    Object.assign(window, { seen })
    const start = document.startViewTransition.bind(document)
    const marked = () =>
      [...document.querySelectorAll<HTMLElement>('[data-cover]')].filter((item) => item.style.viewTransitionName).length
    document.startViewTransition = ((update: () => Promise<void>) => {
      const before = marked()
      return start(async () => {
        await update()
        seen.push(before === 1 && marked() === 1)
      })
    }) as typeof document.startViewTransition
  })
  return () => page.evaluate(() => (window as unknown as { seen: boolean[] }).seen)
}

test('la foto va de la tarjeta a la ficha y vuelve a ella', async ({ page }) => {
  const seen = await record(page)
  await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Receta 24', exact: true }).click()
  await expect(page).toHaveURL(recipePath(24))
  await expect.poll(seen).toEqual([true])
  await page.getByRole('button', { name: 'Volver' }).click()
  await expect(page.getByRole('link', { name: 'Receta 24', exact: true })).toBeInViewport()
  await expect.poll(seen).toEqual([true, true])
  // Al acabar no queda ninguna foto apartada
  await expect.poll(() => page.locator('[data-cover][style*="view-transition-name"]').count()).toBe(0)
})

test('buscar no la usa: Inicio y el recetario son la misma pantalla', async ({ page }) => {
  const seen = await record(page)
  await mockApi(page)
  await page.goto('/')
  await page.getByRole('link', { name: 'Todas las recetas', exact: true }).click()
  await expect(page).toHaveURL('/recetas')
  await expect(page.getByRole('article').first()).toBeVisible()
  expect(await seen()).toEqual([])
})

test('con menos movimiento se cambia sin animación', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const seen = await record(page)
  await mockApi(page)
  await page.goto('/recetas')
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Tarta de manzana 1' })).toBeVisible()
  expect(await seen()).toEqual([])
})

test('lo que ya se sabe de la receta se ve mientras llega el resto', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas')
  await expect(page.getByRole('article').first()).toBeVisible()
  let answer = () => {}
  const wait = new Promise<void>((resolve) => (answer = resolve))
  await page.route(`${API}/api/v1${recipePath(1).replace('/recetas', '/recipes')}`, async (route) => {
    await wait
    await route.fallback()
  })
  await page.getByRole('link', { name: 'Receta 1', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Receta 1' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cocinar' })).toBeHidden()
  answer()
  await expect(page.getByRole('button', { name: 'Cocinar' })).toBeVisible()
})

test('Ctrl+K lleva al buscador', async ({ page }) => {
  await mockApi(page)
  await page.goto('/recetas?q=ajo')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('combobox', { name: 'Buscar' })).toBeFocused()
})
