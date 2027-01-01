import { test as base, expect, type Page, type Route } from '@playwright/test'
import type {
  Account,
  Category,
  Personal,
  Photo,
  Recipe,
  RecipeBody,
  RecipeIngredient,
  RecipeSummary,
  Source,
  Tag,
} from '../src/api/types'

export { expect }

/** Todas las pruebas fallan si el navegador ha tenido que bloquear algo por la CSP (docker/recetas.conf.template). */
export const test = base.extend<{ csp: void }>({
  csp: [
    async ({ page }, use) => {
      const blocked: string[] = []
      page.on('console', (message) => {
        if (message.text().includes('Content Security Policy')) blocked.push(message.text())
      })
      await use()
      expect(blocked).toEqual([])
    },
    { auto: true },
  ],
})

export const API = 'http://api.localhost:8099'

const NAMES = ['Aperitivos', 'Primeros Platos', 'Dulces', 'Bebidas']
const ICONS = ['appetizer', 'first-course', 'dessert', 'drink']
export const categories: Category[] = NAMES.map((name, index) => ({
  id: `01a2a400-0000-7000-8000-00000000c00${index}`,
  name,
  slug: name.toLowerCase().replace(' ', '-'),
  description: null,
  icon: ICONS[index],
  position: index,
  recipes_count: index === 3 ? 0 : 10 * (index + 1),
}))

/** Una foto de mentira: un rectángulo de color con sus medidas. Las de las recetas acabadas en 4. */
const photo = (id: string, alt: string | null = null, width = 1600, height = 1200): Photo => ({
  ...{ id, alt, width, height },
  urls: {
    small: `${API}/img/${id}/small?signature=x`,
    medium: `${API}/img/${id}/medium?signature=x`,
    large: `${API}/img/${id}/large?signature=x`,
  },
})
export const photos = [
  photo('foto-1', 'La tarta entera'),
  photo('foto-2', null, 900, 1600),
  photo('foto-3', 'Un trozo'),
]

const recipe = (index: number): RecipeSummary => ({
  id: `01a2a400-0000-7000-8000-0000000010${String(index).padStart(2, '0')}`,
  title: index % 5 === 0 ? `Receta ${index} con un título tan largo que ocupa varias líneas` : `Receta ${index}`,
  description: null,
  servings: index % 2 === 0 ? 4 : null,
  prep_minutes: index % 3 === 0 ? 80 : null,
  cook_minutes: null,
  difficulty: null,
  user_id: null,
  category: categories[index % 3],
  source: null,
  tags: [],
  cover: index % 10 === 4 ? photos[0] : null,
  // La 3 la han valorado otras tres cuentas
  average_rating: index === 3 ? 4.3 : null,
  ratings_count: index === 3 ? 3 : 0,
  personal: { is_favorite: false, rating: null, notes: null, last_cooked_on: null, times_cooked: 0 },
  version: 1,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
})

const GRAM = {
  id: 'g',
  name: 'gramo',
  plural: 'gramos',
  symbol: 'g',
  kind: 'mass' as const,
  base_factor: 1,
  position: 0,
}
const line = (text: string, quantity: number | null, more: Partial<RecipeIngredient> = {}) => ({
  ...{ text, quantity, unit: null, unit_id: null, ingredient: null, ingredient_id: null, note: null, section: null },
  ...more,
})

/** Las impares dicen para cuántos son y las pares no. La 9 ya no existe. */
function fullRecipe(id: string): Recipe | null {
  const index = Number(id.slice(-2))
  if (index === 9) return null
  const ingredients = [
    line('200 gr. de harina', 200, { section: 'Masa', unit: GRAM }),
    line('1 huevo', 1, { section: 'Masa' }),
    line('2 ó 3 manzanas', null, { section: 'Relleno' }),
    line('Canela', null, { section: 'Relleno' }),
  ]
  const steps = [
    'Mezclar la harina con el huevo.',
    'Extender la masa y poner encima las manzanas.',
    'Hornear 40 minutos.',
  ]
  return {
    ...recipe(index),
    title: `Tarta de manzana ${index}`,
    description: 'Sale mejor de un día para otro.',
    servings: index % 2 === 1 ? 4 : null,
    prep_minutes: 30,
    cook_minutes: 40,
    difficulty: 'easy',
    source: { id: 's', type: 'web', name: 'example.org', url: 'https://example.org/tarta', description: null },
    tags: [{ id: 't', name: 'Horno', slug: 'horno' }],
    author: null,
    ingredients: ingredients.map((item, position) => ({ ...item, id: `ingrediente-${position}`, position })),
    steps: steps.map((text, position) => ({ id: `paso-${position}`, position, text, timer_seconds: null })),
    images: index % 10 === 4 ? photos : [],
    // La 2 la ha escrito otra persona
    can_edit: index !== 2,
    deleted_at: null,
  }
}
export const recipeId = (index: number) => recipe(index).id
export const recipePath = (index: number) => `/recetas/${recipeId(index)}`

const account: Account = {
  id: '01a2a400-0000-7000-8000-00000000d001',
  name: 'Ana María López',
  email: 'ana@example.org',
  avatar_url: null,
  locale: 'es',
  theme: 'system',
  is_admin: false,
}

const tag = (id: string, name: string, recipes_count: number): Tag => ({
  ...{ id, name, slug: name.toLowerCase(), recipes_count },
})
const source = (id: string, name: string, type: Source['type'], recipes_count: number): Source => ({
  ...{ id, name, type, url: type === 'web' ? 'https://example.org/' : null, description: null, recipes_count },
})

/** Lo que organiza quien administra. Cada prueba tiene su copia y puede cambiarla. */
const organized = (): Record<string, (Category | Tag | Source)[]> => ({
  categories: categories.map((category) => ({ ...category })),
  tags: [tag('t', 'Horno', 5), tag('u', 'Verano', 0)],
  sources: [source('s', 'Tía Carmen', 'person', 3), source('w', 'Un blog de cocina', 'web', 1)],
})

/** Los otros catálogos que usa el editor. */
const CATALOGS: Record<string, { id: string; name: string }[]> = {
  '/units': [
    { ...GRAM, id: 'g' },
    { ...GRAM, id: 'kg', name: 'kilo', plural: 'kilos', symbol: 'kg', base_factor: 1000 } as typeof GRAM,
  ],
  '/ingredients': ['Azúcar', 'Harina', 'Huevo'].map((name) => ({ id: name.toLowerCase(), name, slug: name })),
}

/** Entiende «200 g de harina» y los grupos: lo justo para probar el editor. */
function parse(text: string) {
  let section: string | null = null
  const servings = /para (\d+) personas/i.exec(text)?.[1]
  const lines = text.split('\n').filter((item) => item.trim() && !/personas/.test(item))
  return {
    servings: servings ? Number(servings) : null,
    notes: [],
    ingredients: lines.flatMap((item) => {
      const written = item.replace(/^[-•]\s*/, '').trim()
      if (written.endsWith(':')) {
        section = written.slice(0, -1)
        return []
      }
      const [, quantity, unit] = /^(\d+)\s*(g|kg)?\b/.exec(written) ?? []
      const known = CATALOGS['/ingredients'].find(({ name }) => written.toLowerCase().includes(name.toLowerCase()))
      return [
        {
          ...{ section, text: written, quantity: quantity ? Number(quantity) : null },
          ...{ unit_id: unit ?? null, ingredient_id: known?.id ?? null },
        },
      ]
    }),
  }
}

/** La receta que queda al guardar lo que envía la web. */
function stored(base: Recipe, body: RecipeBody, uploaded: Photo[]): Recipe {
  const images = (body.images ?? []).map(({ id, alt }) => ({
    ...[...base.images, ...uploaded].find((item) => item.id === id)!,
    alt: alt ?? null,
  }))
  return {
    ...base,
    ...{ title: body.title, description: body.description ?? null, servings: body.servings ?? null },
    ...{ images, cover: images[0] ?? null },
    category: categories.find(({ id }) => id === body.category_id) ?? null,
    tags: (body.tags ?? []).map((name) => ({ id: name, name, slug: name })),
    ingredients: (body.ingredients ?? []).map((item, position) => ({
      ...{ ...line(item.text, item.quantity ?? null), id: item.id ?? `nueva-${position}`, position },
      ...{ section: item.section ?? null, unit_id: item.unit_id ?? null, ingredient_id: item.ingredient_id ?? null },
    })),
    steps: (body.steps ?? []).map(({ id, text }, position) => ({
      ...{ id: id ?? `nuevo-${position}`, position, text, timer_seconds: null },
    })),
    version: base.version + 1,
  }
}

const invalid = (field: string, message: string) => ({
  ...{ code: 'validation_failed', detail: message, errors: { [field]: [message] } },
})

/** La API de mentira. Lo que se cambie en `state` durante la prueba cambia lo que responde. */
export async function mockApi(page: Page, initial: { signedIn?: boolean; admin?: boolean } = {}) {
  const state = {
    signedIn: initial.signedIn ?? true,
    admin: initial.admin ?? false,
    organized: organized(),
    /** Lo que se ha cambiado al organizar el recetario: el método, la ruta y el cuerpo. */
    changes: [] as string[],
    offline: false,
    /** El token de acceso y el de renovación dejan de valer. */
    revoked: false,
    authorizations: [] as URLSearchParams[],
    tokens: [] as URLSearchParams[],
    /** Rutas de la API pedidas, con su consulta. */
    calls: [] as string[],
    /** Lo que se ha enviado para guardar, en orden. */
    bodies: [] as (RecipeBody & { version?: number })[],
    /** Las recetas creadas, cambiadas o borradas (`null`) durante la prueba. */
    recipes: new Map<string, Recipe | null>(),
    /** La próxima vez que se guarde: lo que responde en lugar de guardar. */
    refuse: null as { status: number; body: object } | null,
    /** La próxima vez que se guarde se hace, pero la respuesta se pierde por el camino. */
    loseAnswer: false,
    /** Las fotos subidas durante la prueba. */
    uploaded: [] as Photo[],
    /** La próxima foto que se suba: lo que responde en lugar de guardarla. */
    refusePhoto: null as { status: number; body: object } | null,
    /** Las fotos esperan aquí antes de quedar subidas. */
    holdPhotos: Promise.resolve(),
    /** Los ficheros de las fotos no llegan. */
    brokenPhotos: false,
    /** Lo que la cuenta tiene apuntado de cada receta, y los días que la ha cocinado. */
    personal: new Map<string, Partial<Personal>>(),
    cooked: new Map<string, string[]>(),
    /** Lo que se apunte espera aquí antes de quedar guardado. */
    holdPersonal: Promise.resolve(),
    /** Lo próximo que se apunte: lo que responde en lugar de guardarlo. */
    refusePersonal: null as { status: number; body: object } | null,
  }
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
  }
  const deleted = new Map<string, Recipe>()
  /** La receta con lo que la cuenta haya apuntado durante la prueba. */
  const annotated = <T extends RecipeSummary>(item: T): T => {
    const days = [...(state.cooked.get(item.id) ?? [])].sort()
    const mine = state.personal.get(item.id) ?? {}
    const count = item.ratings_count + (mine.rating ? 1 : 0)
    const total = (item.average_rating ?? 0) * item.ratings_count + (mine.rating ?? 0)
    return {
      ...item,
      ...{ ratings_count: count, average_rating: count ? Math.round((total / count) * 10) / 10 : null },
      personal: { ...item.personal, ...mine, last_cooked_on: days.at(-1) ?? null, times_cooked: days.length },
    }
  }
  const json = (route: Route, body: unknown, status = 200) => route.fulfill({ status, json: body, headers: cors })

  await page.route(`${API}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    if (state.offline) return route.abort('internetdisconnected')

    if (url.pathname === '/oauth/authorize') {
      state.authorizations.push(url.searchParams)
      const back = new URL(url.searchParams.get('redirect_uri')!)
      back.searchParams.set('state', url.searchParams.get('state')!)
      if (state.signedIn) back.searchParams.set('code', 'codigo')
      else if (url.searchParams.get('prompt') === 'none') back.searchParams.set('error', 'login_required')
      else return route.fulfill({ contentType: 'text/html', body: '<h1>Pantalla de acceso de la API</h1>' })
      return route.fulfill({ status: 302, headers: { location: back.href } })
    }
    if (url.pathname === '/oauth/token') {
      state.tokens.push(new URLSearchParams(request.postData() ?? ''))
      if (state.revoked) return json(route, { error: 'invalid_grant' }, 400)
      return json(route, { access_token: 'acceso', refresh_token: 'renovacion', expires_in: 900 })
    }
    if (url.pathname.startsWith('/img/')) {
      if (state.brokenPhotos) return route.fulfill({ status: 404 })
      const [, , id] = url.pathname.split('/')
      const { width, height } = [...photos, ...state.uploaded].find((item) => item.id === id)!
      const color = `hsl(${(Number(id.slice(-1)) * 83) % 360} 45% 45%)`
      const body = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${color}"/></svg>`
      return route.fulfill({ contentType: 'image/svg+xml', body })
    }
    if (url.pathname === '/salir') return route.fulfill({ contentType: 'text/html', body: '<h1>Hasta luego</h1>' })

    const path = url.pathname.replace('/api/v1', '')
    state.calls.push(`${request.method()} ${path}${url.search}`)
    if (state.revoked) return json(route, { code: 'unauthenticated', detail: 'Sin sesión' }, 401)
    if (/^\/recipes\/[^/]+\/pdf$/.test(path))
      return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7 ficha', headers: cors })
    if (path === '/config') return json(route, { data: { account_url: `${API}/cuenta` } })
    if (path === '/me') return json(route, { data: { ...account, is_admin: state.admin } })
    if (path === '/me/devices/current') return route.fulfill({ status: 204, headers: cors })
    if (path === '/recipes' && request.method() === 'GET') {
      const found = recipes(url.searchParams, state.personal)
      return json(route, { ...found, data: found.data.map(annotated) })
    }
    if (path === '/ingredients/parse')
      return json(route, { data: parse((request.postDataJSON() as { text: string }).text) })
    if (request.method() === 'POST' && path === '/ingredients') {
      const entry = request.postDataJSON() as { name: string }
      return json(route, { data: { ...entry, id: `nuevo-${entry.name}` } }, 201)
    }
    if (path === '/images') {
      await state.holdPhotos
      const { refusePhoto } = state
      state.refusePhoto = null
      if (refusePhoto) return json(route, refusePhoto.body, refusePhoto.status)
      state.uploaded.push(photo(`subida-${state.uploaded.length + 1}`))
      return json(route, { data: state.uploaded.at(-1) }, 201)
    }
    if (CATALOGS[path]) return json(route, { data: CATALOGS[path] })

    const [, collection, id, action] = path.split('/')
    const entries = state.organized[collection]
    if (entries) {
      if (request.method() === 'GET') return json(route, { data: entries })
      state.changes.push([request.method(), path, request.postData()].filter(Boolean).join(' '))
      if (request.method() === 'DELETE') {
        state.organized[collection] = entries.filter((entry) => entry.id !== id)
        return route.fulfill({ status: 204, headers: cors })
      }
      const body = request.postDataJSON() as Partial<Category>
      if (entries.some((entry) => entry.id !== id && entry.name.toLowerCase() === body.name?.toLowerCase()))
        return json(route, invalid('name', 'Ya existe con ese nombre.'), 422)
      const before = entries.find((entry) => entry.id === id) ?? { id: `nuevo-${body.name}` }
      const { recipes_count, ...entry } = { recipes_count: 0, ...before, ...body } as Category
      if (body.name) entry.slug = body.name.toLowerCase().replaceAll(' ', '-')
      const position = (item: object) => (item as Partial<Category>).position ?? 0
      state.organized[collection] = [
        ...entries.filter((item) => item.id !== entry.id),
        { ...entry, recipes_count },
      ].sort((a, b) => position(a) - position(b) || a.name.localeCompare(b.name, 'es'))
      return json(route, { data: entry }, id ? 200 : 201)
    }
    if (collection === 'recipes') {
      const find = (key: string) => (state.recipes.has(key) ? state.recipes.get(key)! : fullRecipe(key))
      if (action === 'personal' || action === 'cooked') {
        await state.holdPersonal
        const { refusePersonal } = state
        state.refusePersonal = null
        if (refusePersonal) return json(route, refusePersonal.body, refusePersonal.status)
        const change = request.postDataJSON() as (Partial<Personal> & { date?: string }) | null
        const days = state.cooked.get(id) ?? []
        if (action === 'personal') state.personal.set(id, { ...state.personal.get(id), ...change })
        else if (change?.date) state.cooked.set(id, [...new Set([...days, change.date])])
        else
          state.cooked.set(
            id,
            days.filter((day) => !path.endsWith(day)),
          )
        return json(route, { data: annotated(recipe(Number(id.slice(-2)))) })
      }
      if (request.method() === 'GET') {
        const found = find(id)
        if (found) return json(route, { data: annotated(found) })
      } else if (request.method() === 'DELETE') {
        deleted.set(id, find(id)!)
        state.recipes.set(id, null)
        return route.fulfill({ status: 204, headers: cors })
      } else if (action === 'restore') {
        state.recipes.set(id, deleted.get(id)!)
        return json(route, { data: deleted.get(id) })
      } else {
        const body = request.postDataJSON() as RecipeBody & { version?: number }
        state.bodies.push(body)
        const { refuse } = state
        state.refuse = null
        if (refuse) return json(route, refuse.body, refuse.status)
        const key = id ?? body.id!
        const conflict = { code: 'conflict', detail: 'Ha cambiado' }
        if (!id && state.recipes.has(key)) return json(route, conflict, 409)
        const before = find(key)
        if (id && body.version && body.version !== before!.version) return json(route, conflict, 409)
        const next = stored(before ?? { ...fullRecipe(recipe(1).id)!, id: key, version: 0 }, body, state.uploaded)
        state.recipes.set(key, next)
        if (state.loseAnswer) {
          state.loseAnswer = false
          return route.abort('connectionreset')
        }
        return json(route, { data: next }, id ? 200 : 201)
      }
    }
    return json(route, { code: 'not_found', detail: 'No existe' }, 404)
  })
  return state
}

function recipes(query: URLSearchParams, personal: Map<string, Partial<Personal>>) {
  const page = Number(query.get('page') ?? 1)
  if (query.get('favorite')) {
    const favorites = [...personal]
      .filter(([, { is_favorite }]) => is_favorite)
      .map(([id]) => recipe(Number(id.slice(-2))))
    return { data: favorites, meta: { current_page: 1, last_page: 1, per_page: 24, total: favorites.length } }
  }
  const total = query.get('q') === 'nada' ? 0 : query.get('q') ? 3 : 60
  const count = Math.max(0, Math.min(24, total - (page - 1) * 24))
  return {
    data: Array.from({ length: count }, (_, index) => recipe((page - 1) * 24 + index + 1)),
    meta: { current_page: page, last_page: Math.max(1, Math.ceil(total / 24)), per_page: 24, total },
  }
}

/**
 * La web se abre sin llegar al servidor, como la deja el service worker (src/sw.js), que en casi todas las
 * pruebas no está. Devuelve cómo recuperar la conexión.
 */
export async function goOffline(page: Page, api: { offline: boolean }): Promise<() => Promise<void>> {
  api.offline = true
  await page.route('**/config.js', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ response, body: `${await response.text()}\nwindow.__RECETAS_OFFLINE__ = true` })
  })
  return async () => {
    await page.unroute('**/config.js')
    api.offline = false
  }
}
