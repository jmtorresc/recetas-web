import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import vue from '@vitejs/plugin-vue'
import vuetify from 'vite-plugin-vuetify'
import type { Connect, Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/**
 * En desarrollo sirve /config.js a partir de variables de entorno, como hará nginx en producción:
 * la misma compilación vale para cualquier servidor.
 */
function runtimeConfig(): Plugin {
  const serve = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use('/config.js', (_req, res) => {
      const config = {
        apiUrl: process.env.RECETAS_API_URL ?? 'http://localhost:8001',
        clientId: process.env.RECETAS_CLIENT_ID ?? '01a2a400-0000-7000-8000-00000000a001',
      }
      res.setHeader('Content-Type', 'text/javascript')
      res.end(`window.__RECETAS_CONFIG__ = ${JSON.stringify(config)};`)
    })
  }
  return { name: 'recetas-runtime-config', configureServer: serve, configurePreviewServer: serve }
}

/** Al compilar, escribe /sw.js: src/sw.js con la lista de ficheros y una versión que cambia si cambia algo. */
function serviceWorker(): Plugin {
  return {
    name: 'recetas-service-worker',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const code = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      const assets = Object.keys(bundle)
        .filter((file) => file.startsWith('assets/'))
        .map((file) => `/${file}`)
      const page = readFileSync(join(dir!, 'index.html'))
      const version = createHash('sha256')
        .update(code + assets.join())
        .update(page)
        .digest('hex')
      writeFileSync(
        join(dir!, 'sw.js'),
        code.replace('__VERSION__', version.slice(0, 12)).replace('__ASSETS__', JSON.stringify(assets)),
      )
    },
  }
}

/**
 * Con `autoImport`, cada componente de Vuetify se importa la primera vez que aparece; en desarrollo
 * Vite lo optimizaría sobre la marcha y recargaría la página, y una recarga en /auth/callback pierde
 * la sesión recién iniciada. Se preparan todos al arrancar.
 */
const vuetifyComponents = readdirSync(
  fileURLToPath(new URL('./node_modules/vuetify/lib/components', import.meta.url)),
  { withFileTypes: true },
)
  .filter((entry) => entry.isDirectory() && /^V[A-Z]/.test(entry.name))
  .map((entry) => `vuetify/components/${entry.name}`)

export default defineConfig({
  plugins: [vue(), vuetify({ autoImport: true }), runtimeConfig(), serviceWorker()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: { port: 5174, strictPort: true },
  optimizeDeps: { include: [...vuetifyComponents, 'vuetify/directives', 'vue-draggable-plus'] },
  build: { sourcemap: false },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.spec.ts'],
    setupFiles: ['src/testing/setup.ts'],
    server: { deps: { inline: ['vuetify'] } },
  },
})
