import { defineConfig, devices } from '@playwright/test'

/**
 * Pruebas en un navegador de verdad sobre la web compilada, con una API simulada (e2e/api.ts): no
 * necesitan base de datos ni cuentas, y se pueden probar los fallos de la red y de la sesión.
 *
 * `./comprobar web` pone en RECETAS_E2E_URL la imagen de producción. Sin ella, la compilan y la sirven aquí.
 */
const local = 'http://localhost:5199'
const baseURL = process.env.RECETAS_E2E_URL ?? local

export default defineConfig({
  testDir: './e2e',
  timeout: 20_000,
  fullyParallel: true,
  workers: 3,
  reporter: [['list']],
  // Con service worker, page.route() no ve todas las peticiones: solo lo deja pasar aplicacion.spec.ts
  use: { baseURL, locale: 'es-ES', trace: 'retain-on-failure', serviceWorkers: 'block' },
  webServer:
    baseURL === local
      ? {
          command: 'npx vite build && npx vite preview --port 5199 --strictPort',
          url: local,
          env: { RECETAS_API_URL: 'http://api.localhost:8099' },
          timeout: 60_000,
        }
      : undefined,
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'] }, testIgnore: /movil\.spec\.ts/ },
    { name: 'movil', use: { ...devices['Pixel 7'] }, testMatch: /(movil|accesibilidad)\.spec\.ts/ },
  ],
})
