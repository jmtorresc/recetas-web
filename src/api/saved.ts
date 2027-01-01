import { toRaw } from 'vue'
import type { Account, Recipe } from './types'

/**
 * Lo que queda en este navegador para leer sin conexión: las recetas que se han abierto, con sus fotos, y de
 * quién son. Es de la cuenta y no la sobrevive: se borra entero cuando se acaba la sesión, aquí o en el
 * servidor (src/features/auth/store.ts).
 *
 * Está en dos cachés del navegador, porque el service worker (src/sw.js) también tiene que leer las fotos. Sin
 * almacenamiento, o lleno, todo sigue igual y simplemente no se guarda.
 */
const RECIPES = 'copia-recetas'
/** El mismo nombre y las mismas claves que en src/sw.js. */
const PHOTOS = 'copia-fotos'
const ACCOUNT_KEY = '/copia/cuenta'
const recipeKey = (id: string) => `/copia/recetas/${id}`
const photoKey = (id: string) => `/copia/fotos/${id}`

/** Las que se abrieron hace más tiempo dejan sitio a las demás. */
const MAX_RECIPES = 300

/** De una en una: si no, algo que se estaba guardando podría quedarse después de borrarlo todo. */
let last: Promise<unknown> = Promise.resolve()
function next<T>(task: () => Promise<T>, otherwise: T): Promise<T> {
  const result = last.then(async () => {
    try {
      return await task()
    } catch {
      return otherwise
    }
  })
  last = result
  return result
}

const recipesIn = async (cache: Cache) => (await cache.keys()).filter(({ url }) => url.includes(recipeKey('')))
const parse = async <T>(response: Response | undefined) => (response ? ((await response.json()) as T) : null)
const read = async <T>(cache: Cache, key: string) => parse<T>(await cache.match(key))

export const keepAccount = (account: Account): Promise<void> =>
  next(async () => (await caches.open(RECIPES)).put(ACCOUNT_KEY, new Response(JSON.stringify(account))), undefined)

/** De quién son las recetas guardadas; `null` si no hay ninguna. */
export const savedAccount = (): Promise<Account | null> =>
  next(async () => {
    const cache = await caches.open(RECIPES)
    return (await recipesIn(cache)).length ? read<Account>(cache, ACCOUNT_KEY) : null
  }, null)

/** Guarda una receta que se ha abierto. Sus fotos, después y sin que nadie las espere. */
export async function keepRecipe(recipe: Recipe): Promise<void> {
  const kept = JSON.stringify(toRaw(recipe))
  const { id, images } = JSON.parse(kept) as Recipe
  const missing = await next(async () => {
    const cache = await caches.open(RECIPES)
    const before = await read<Recipe>(cache, recipeKey(id))
    // Se quita y se vuelve a poner: así queda al final, con las últimas
    await cache.delete(recipeKey(id))
    await cache.put(recipeKey(id), new Response(kept))
    await forgetPhotos(before?.images.filter((old) => !images.some((image) => image.id === old.id)))

    for (const request of (await recipesIn(cache)).slice(0, -MAX_RECIPES)) await remove(cache, request)

    const photos = await caches.open(PHOTOS)
    const saved = await Promise.all(images.map((image) => photos.match(photoKey(image.id))))
    return images.filter((_, index) => !saved[index])
  }, [])

  // Quien ha pedido gastar menos datos ya tiene las que haya visto
  if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return
  for (const image of missing) {
    const photo = await fetch(image.urls.medium, { mode: 'no-cors', credentials: 'omit' }).catch(() => null)
    // Una respuesta «opaca» es la de otro dominio: no se puede mirar, pero vale para enseñarla
    if (!photo || !(photo.ok || photo.type === 'opaque')) continue
    await next(async () => {
      // Mientras llegaba pueden haber quitado la receta, o cerrado la sesión
      if (!(await caches.has(RECIPES)) || !(await (await caches.open(RECIPES)).match(recipeKey(id)))) return
      await (await caches.open(PHOTOS)).put(photoKey(image.id), photo)
    }, undefined)
  }
}

/** Cambia algo de una receta guardada: lo que la cuenta apunta de ella. */
export const changeRecipe = (id: string, change: Partial<Recipe>): Promise<void> =>
  next(async () => {
    const cache = await caches.open(RECIPES)
    const recipe = await read<Recipe>(cache, recipeKey(id))
    if (recipe) await cache.put(recipeKey(id), new Response(JSON.stringify({ ...recipe, ...change })))
  }, undefined)

/** Cambia algo de todas las recetas guardadas. `change` devuelve `null` si en esa no hay nada que cambiar. */
export const changeRecipes = (change: (recipe: Recipe) => Partial<Recipe> | null): Promise<void> =>
  next(async () => {
    const cache = await caches.open(RECIPES)
    for (const request of await recipesIn(cache)) {
      const recipe = await parse<Recipe>(await cache.match(request))
      const changed = recipe && change(recipe)
      if (changed) await cache.put(request, new Response(JSON.stringify({ ...recipe, ...changed })))
    }
  }, undefined)

export const savedRecipe = (id: string): Promise<Recipe | null> =>
  next(async () => read<Recipe>(await caches.open(RECIPES), recipeKey(id)), null)

export const savedRecipes = (): Promise<Recipe[]> =>
  next(async () => {
    const cache = await caches.open(RECIPES)
    const recipes = await Promise.all(
      (await recipesIn(cache)).map(async (request) => parse<Recipe>(await cache.match(request))),
    )
    return recipes.filter((recipe) => recipe !== null)
  }, [])

export const dropRecipe = (id: string): Promise<void> =>
  next(async () => remove(await caches.open(RECIPES), recipeKey(id)), undefined)

/** Se acaba la sesión: no queda nada de la cuenta. */
export const dropAll = (): Promise<void> =>
  next(async () => {
    await Promise.all([caches.delete(RECIPES), caches.delete(PHOTOS)])
  }, undefined)

async function remove(cache: Cache, key: string | Request): Promise<void> {
  const recipe = await parse<Recipe>(await cache.match(key))
  await cache.delete(key)
  await forgetPhotos(recipe?.images)
}

async function forgetPhotos(images: Recipe['images'] = []): Promise<void> {
  if (!images.length) return
  const photos = await caches.open(PHOTOS)
  await Promise.all(images.map((image) => photos.delete(photoKey(image.id))))
}
