import { watchEffect } from 'vue'
import { createRouter, createWebHistory, type RouteRecordInfo } from 'vue-router'
import { useAuthStore } from '@/features/auth/store'
import { pageTitle } from '@/lib/pageTitle'
import { i18n } from '@/plugins/i18n'
import { useConnectionStore } from '@/stores/connection'

/** Las rutas con sus parámetros: un nombre mal escrito o un parámetro que falta no compila. */
interface RouteNamedMap {
  home: RouteRecordInfo<'home', '/'>
  recipes: RouteRecordInfo<'recipes', '/recetas'>
  recipe: RouteRecordInfo<'recipe', '/recetas/:id', { id: string }, { id: string }>
  'recipe-new': RouteRecordInfo<'recipe-new', '/recetas/nueva'>
  'recipe-edit': RouteRecordInfo<'recipe-edit', '/recetas/:id/editar', { id: string }, { id: string }>
  organize: RouteRecordInfo<'organize', '/organizar/:list?', { list?: string | null }, { list?: string }>
  welcome: RouteRecordInfo<'welcome', '/bienvenida'>
  'auth-callback': RouteRecordInfo<'auth-callback', '/auth/callback'>
  offline: RouteRecordInfo<'offline', '/sin-conexion'>
  'not-found': RouteRecordInfo<'not-found', '/:path(.*)*', { path?: string[] }, { path?: string[] }>
}

declare module 'vue-router' {
  interface TypesConfig {
    RouteNamedMap: RouteNamedMap
  }
  interface RouteMeta {
    /** Se ve sin haber entrado. */
    public?: boolean
    /** Clave del título de la pestaña. */
    title?: string
    /** Se está escribiendo: sin barra de navegación en el móvil, y cada dirección empieza de cero. */
    editor?: boolean
    /** No sirve de nada sin el servidor. Las del editor, tampoco. */
    online?: boolean
  }
}

// Inicio y el recetario son la misma pantalla: al buscar, el buscador sube y deja sitio a las recetas
const RecipesView = () => import('@/features/recipes/RecipesView.vue')
const RecipeEditorView = () => import('@/features/recipes/editor/RecipeEditorView.vue')

/**
 * En producción la web comparte dominio con la API: no pueden usarse sus rutas (/api, /oauth, /login,
 * /cuenta, /salir… ver Api/routes). Las que se puedan abrir sin conexión van también en src/sw.js.
 */
export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/auth/callback',
      name: 'auth-callback',
      component: () => import('@/features/auth/AuthCallbackView.vue'),
      meta: { public: true },
    },
    {
      path: '/bienvenida',
      name: 'welcome',
      component: () => import('@/features/auth/WelcomeView.vue'),
      meta: { public: true },
    },
    {
      path: '/sin-conexion',
      name: 'offline',
      component: () => import('@/features/errors/OfflineView.vue'),
      meta: { public: true, title: 'errors.offlineTitle' },
    },
    {
      path: '/',
      component: () => import('@/layout/AppShell.vue'),
      children: [
        { path: '', name: 'home', component: RecipesView },
        { path: 'recetas', name: 'recipes', component: RecipesView, meta: { title: 'nav.recipes' } },
        { path: 'recetas/nueva', name: 'recipe-new', component: RecipeEditorView, meta: { editor: true } },
        {
          path: 'recetas/:id([0-9a-fA-F-]{36})/editar',
          name: 'recipe-edit',
          component: RecipeEditorView,
          meta: { editor: true },
        },
        {
          path: 'recetas/:id([0-9a-fA-F-]{36})',
          name: 'recipe',
          component: () => import('@/features/recipes/RecipeView.vue'),
        },
        {
          path: 'organizar/:list(etiquetas|fuentes)?',
          name: 'organize',
          component: () => import('@/features/organize/OrganizeView.vue'),
          meta: { title: 'organize.title', online: true },
        },
        {
          path: ':path(.*)*',
          name: 'not-found',
          component: () => import('@/features/errors/NotFoundView.vue'),
          meta: { title: 'errors.notFoundTitle' },
        },
      ],
    },
  ],
  scrollBehavior: (to, from, saved) => {
    // El modo cocina y las fotos se abren y se cierran sobre la misma receta
    if (to.name === 'recipe' && to.path === from.path) return false
    return saved ?? { top: 0 }
  },
})

/** Rutas privadas: sin sesión se intenta recuperar en silencio; si no hay, a la bienvenida. */
router.beforeEach(async (to, from) => {
  if (to.meta.public) return true
  const auth = useAuthStore()
  const connection = useConnectionStore()
  const query = to.fullPath === '/' ? {} : { ir: to.fullPath }
  if (auth.status === 'unknown') {
    // Recuperar la sesión es ir al servidor: sin él, saldría la página de error del navegador
    if (!connection.offline) await auth.restore(to.fullPath)
    else if (!(await auth.openSaved())) return { name: 'offline', query }
  } else if (auth.status === 'offline' && !connection.offline && to.path !== from.path) {
    // Ha vuelto la conexión: al cambiar de pantalla no se interrumpe a nadie
    await auth.reconnect(to.fullPath)
  }
  // Las recetas guardadas se leen, pero no se escriben
  if (auth.status === 'offline' && (to.meta.editor || to.meta.online)) return { name: 'offline', query }
  // Con la sesión caducada se sigue viendo lo cargado, con un aviso para volver a entrar
  if (auth.status === 'anonymous') return { name: 'welcome', query }
  return true
})

watchEffect(() => {
  const { title } = router.currentRoute.value.meta
  const shown = pageTitle.value ?? (title && i18n.global.t(title))
  const name = i18n.global.t('app.name')
  document.title = shown ? `${shown} · ${name}` : name
})
