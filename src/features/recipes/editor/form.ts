import type { IngredientLine, Photo, Recipe, RecipeBody } from '@/api/types'
import { uuid7 } from '@/lib/uuid'

/**
 * Lo que se edita de una receta. Los grupos de ingredientes («Para la masa») son una fila más de la
 * lista: cada línea es del último que tiene encima, y arrastrarla la cambia de grupo.
 */
export interface GroupRow {
  key: string
  kind: 'group'
  name: string
}

export interface LineRow {
  key: string
  kind: 'line'
  id?: string
  text: string
  /** El texto del que han salido la cantidad, la unidad y el ingrediente. */
  read: string
  quantity: number | null
  unit_id: string | null
  ingredient_id: string | null
  note: string | null
}

export type IngredientRow = GroupRow | LineRow

export interface StepRow {
  key: string
  id?: string
  text: string
  timer_seconds: number | null
}

export interface PhotoRow {
  key: string
  /** La foto ya subida; null mientras se sube. */
  image: Photo | null
  /** Lo que se ve en ella. */
  alt: string
}

export interface RecipeForm {
  title: string
  description: string
  servings: number | null
  prep_minutes: number | null
  cook_minutes: number | null
  difficulty: Recipe['difficulty']
  category_id: string | null
  source_id: string | null
  tags: string[]
  photos: PhotoRow[]
  ingredients: IngredientRow[]
  steps: StepRow[]
}

export const newGroup = (name = ''): GroupRow => ({ key: uuid7(), kind: 'group', name })

export const newLine = (line: Partial<Omit<LineRow, 'key' | 'kind'>> = {}): LineRow => ({
  ...{ key: uuid7(), kind: 'line', text: '', read: line.text ?? '' },
  ...{ quantity: null, unit_id: null, ingredient_id: null, note: null },
  ...line,
})

export const newStep = (step: Partial<Omit<StepRow, 'key'>> = {}): StepRow => ({
  ...{ key: uuid7(), text: '', timer_seconds: null },
  ...step,
})

export const newPhoto = (image: Photo | null = null): PhotoRow => ({ key: uuid7(), image, alt: image?.alt ?? '' })

export const emptyForm = (): RecipeForm => ({
  ...{ title: '', description: '', servings: null, prep_minutes: null, cook_minutes: null, difficulty: null },
  ...{ category_id: null, source_id: null, tags: [], photos: [], ingredients: [newLine()], steps: [newStep()] },
})

/** Las filas de unas líneas con su grupo: una cabecera cada vez que cambia. */
export function toRows(lines: (IngredientLine & { id?: string; note?: string | null })[]): IngredientRow[] {
  const rows: IngredientRow[] = []
  let current: string | null = null
  for (const { section, id, text, quantity, unit_id, ingredient_id, note } of lines) {
    if (section !== current) rows.push(newGroup(section ?? ''))
    current = section
    rows.push(newLine({ ...(id && { id }), text, quantity, unit_id, ingredient_id, note: note ?? null }))
  }
  return rows
}

export function fromRecipe(recipe: Recipe): RecipeForm {
  return {
    title: recipe.title,
    description: recipe.description ?? '',
    servings: recipe.servings,
    prep_minutes: recipe.prep_minutes,
    cook_minutes: recipe.cook_minutes,
    difficulty: recipe.difficulty,
    category_id: recipe.category?.id ?? null,
    source_id: recipe.source?.id ?? null,
    tags: recipe.tags.map((tag) => tag.name),
    photos: recipe.images.map(newPhoto),
    ingredients: recipe.ingredients.length ? toRows(recipe.ingredients) : [newLine()],
    steps: recipe.steps.length
      ? recipe.steps.map(({ id, text, timer_seconds }) => newStep({ id, text, timer_seconds }))
      : [newStep()],
  }
}

/** Otra receta con lo mismo: sus líneas y sus pasos serán nuevos. Las fotos son del plato de la primera. */
export function copyOf(recipe: Recipe, title: string): RecipeForm {
  const form = fromRecipe(recipe)
  for (const row of [...form.ingredients, ...form.steps]) if ('id' in row) delete row.id
  return { ...form, photos: [], title: title.slice(0, 150) }
}

export interface Outgoing {
  body: RecipeBody
  /** La fila de la que sale cada foto, cada línea y cada paso, para llevar allí sus errores. */
  rows: { images: string[]; ingredients: string[]; steps: string[] }
}

/** Lo que se envía a la API. Las filas sin texto y las fotos a medio subir no cuentan. */
export function toRequest(form: RecipeForm): Outgoing {
  const rows: Outgoing['rows'] = { images: [], ingredients: [], steps: [] }
  const images: NonNullable<RecipeBody['images']> = []
  for (const { key, image, alt } of form.photos) {
    if (!image) continue
    images.push({ id: image.id, alt: alt.trim() || null })
    rows.images.push(key)
  }
  const ingredients: NonNullable<RecipeBody['ingredients']> = []
  let section: string | null = null
  for (const row of form.ingredients) {
    if (row.kind === 'group') section = row.name.trim() || null
    else if (row.text.trim()) {
      const { id, quantity, unit_id, ingredient_id, note } = row
      // El campo crece con el texto, pero una línea es una sola
      const text = row.text.trim().replace(/\s*\n\s*/g, ' ')
      ingredients.push({ ...(id && { id }), section, text, quantity, unit_id, ingredient_id, note })
      rows.ingredients.push(row.key)
    }
  }
  const steps: NonNullable<RecipeBody['steps']> = []
  for (const { key, id, text, timer_seconds } of form.steps) {
    if (!text.trim()) continue
    steps.push({ ...(id && { id }), text: text.trim(), timer_seconds })
    rows.steps.push(key)
  }

  return {
    rows,
    body: {
      title: form.title.trim(),
      description: form.description.trim() || null,
      servings: form.servings,
      prep_minutes: form.prep_minutes,
      cook_minutes: form.cook_minutes,
      difficulty: form.difficulty,
      category_id: form.category_id,
      source_id: form.source_id,
      tags: form.tags.map((tag) => tag.trim()).filter(Boolean),
      images,
      ingredients,
      steps,
    },
  }
}

/** Una preparación copiada de otro sitio: un paso por línea, sin viñetas ni números. */
export function splitSteps(text: string): string[] {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/^\s*(?:[-*•·–—▢□☐✓]|(?:paso\s+)?\d{1,2}\s*[.):-](?!\d))\s*/iu, '').trim())
    .filter(Boolean)
}
