import { beforeEach, describe, expect, it } from 'vitest'
import type { Recipe } from '@/api/types'
import { fold, matches } from '@/lib/text'
import { uuid7 } from '@/lib/uuid'
import { readQuantity } from '../scale'
import { forgetDraft, readDraft, writeDraft } from './draft'
import {
  copyOf,
  emptyForm,
  fromRecipe,
  newGroup,
  newLine,
  newPhoto,
  newStep,
  splitSteps,
  toRequest,
  toRows,
  type RecipeForm,
} from './form'

const line = (id: string, section: string | null, text: string) => ({
  ...{ id, section, text, position: 0, note: null },
  ...{ quantity: 1, unit_id: null, ingredient_id: null, unit: null, ingredient: null },
})

const recipe = {
  ...{ id: 'r', title: 'Tarta', description: null, servings: 4, prep_minutes: 10, cook_minutes: null },
  ...{ difficulty: 'easy', category: { id: 'c' }, source: null, tags: [{ id: 't', name: 'Horno' }], version: 3 },
  ingredients: [line('1', null, '1 huevo'), line('2', 'Masa', '1 taza de harina'), line('3', null, '1 pizca de sal')],
  steps: [{ id: 'p', position: 0, text: 'Hornear.', timer_seconds: 60 }],
  images: [
    { id: 'f1', alt: 'Entera' },
    { id: 'f2', alt: null },
  ],
} as unknown as Recipe

describe('de la receta al formulario y vuelta', () => {
  it('los grupos son una fila más, también al volver a las líneas sin grupo', () => {
    const rows = fromRecipe(recipe).ingredients
    expect(rows.map((row) => (row.kind === 'group' ? `[${row.name}]` : row.text))).toEqual([
      ...['1 huevo', '[Masa]', '1 taza de harina', '[]', '1 pizca de sal'],
    ])
  })

  it('sin cambios se envía lo mismo que había', () => {
    const { body } = toRequest(fromRecipe(recipe))
    expect(body).toMatchObject({ title: 'Tarta', description: null, servings: 4, category_id: 'c', tags: ['Horno'] })
    expect(body.ingredients!.map(({ id, section, text }) => [id, section, text])).toEqual([
      ['1', null, '1 huevo'],
      ['2', 'Masa', '1 taza de harina'],
      ['3', null, '1 pizca de sal'],
    ])
    expect(body.steps).toEqual([{ id: 'p', text: 'Hornear.', timer_seconds: 60 }])
    expect(body.images).toEqual([
      { id: 'f1', alt: 'Entera' },
      { id: 'f2', alt: null },
    ])
  })

  it('una copia lleva lo mismo, pero sus líneas y sus pasos son otros', () => {
    const { body } = toRequest(copyOf(recipe, 'x'.repeat(200)))
    expect(body.title).toHaveLength(150)
    expect(body.ingredients).toHaveLength(3)
    for (const row of [...body.ingredients!, ...body.steps!]) expect(row).not.toHaveProperty('id')
    expect(body.images).toEqual([])
  })

  it('las filas vacías no se envían y cada una enviada recuerda de cuál viene', () => {
    const [group, blank, salt] = [newGroup('  '), newLine({ text: '  ' }), newLine({ text: ' sal\ngorda ' })]
    const [empty, step] = [newStep(), newStep({ text: 'Mezclar.' })]
    const form = { ...emptyForm(), title: ' Pan ', tags: [' ', 'Horno '], ingredients: [group, blank, salt] }
    const { body, rows } = toRequest({ ...form, steps: [empty, step] })
    expect(body).toMatchObject({ title: 'Pan', tags: ['Horno'], ingredients: [{ section: null, text: 'sal gorda' }] })
    expect(rows).toEqual({ images: [], ingredients: [salt.key], steps: [step.key] })
  })

  it('una lista entendida por la API abre un grupo cada vez que cambia', () => {
    const read = (section: string | null, text: string) => ({
      ...{ section, text, quantity: null, unit_id: null, ingredient_id: null },
    })
    const rows = toRows([read('Masa', 'harina'), read('Masa', 'agua'), read('Relleno', 'nata')])
    expect(rows.map((row) => row.kind)).toEqual(['group', 'line', 'line', 'group', 'line'])
  })
})

describe('preparación pegada', () => {
  it.each([
    ['1. Mezclar.\n2) Hornear.\r\n\r\n3 - Servir.', ['Mezclar.', 'Hornear.', 'Servir.']],
    ['Paso 1: Mezclar.\nPaso 2: Hornear.', ['Mezclar.', 'Hornear.']],
    ['• Mezclar\n- Hornear', ['Mezclar', 'Hornear']],
    // Un número que es parte del texto se queda
    ['200 g de harina se tamizan\n10-15 minutos de horno', ['200 g de harina se tamizan', '10-15 minutos de horno']],
    ['1.5 litros de agua a hervir', ['1.5 litros de agua a hervir']],
    [' \n ', []],
  ])('%j', (text, steps) => expect(splitSteps(text)).toEqual(steps))
})

describe('cantidad escrita en un campo', () => {
  it.each([
    ['2', 2],
    ['1,5', 1.5],
    ['1.5', 1.5],
    ['1.500', 1.5],
    ['1/2', 0.5],
    ['1 1/2', 1.5],
    ['1 ½', 1.5],
    ['', null],
    ['0', null],
    ['mucha', null],
    ['2 kg', null],
  ])('%j → %s', (text, quantity) => expect(readQuantity(text)).toBe(quantity))
})

describe('borrador', () => {
  beforeEach(() => localStorage.clear())

  it('se recupera lo escrito, con la versión que se estaba cambiando', () => {
    const form = fromRecipe(recipe)
    writeDraft('r', { version: 3, form })
    const draft = readDraft('r')!
    expect(draft.version).toBe(3)
    expect(toRequest(draft.form).body).toEqual(toRequest(form).body)
    expect(readDraft('otra')).toBeNull()
    forgetDraft('r')
    expect(readDraft('r')).toBeNull()
  })

  it('no guarda las fotos a medio subir, y vale uno de antes de que hubiera fotos', () => {
    const { photos, ...older } = fromRecipe(recipe)
    writeDraft('r', { version: 3, form: { ...older, photos: [...photos, newPhoto()] } })
    expect(readDraft('r')!.form.photos.map((row) => row.image!.id)).toEqual(['f1', 'f2'])
    writeDraft('r', { version: 3, form: older as RecipeForm })
    expect(readDraft('r')!.form.photos).toEqual([])
  })

  it.each(['no es json', '{}', '{"version":1,"form":{}}', '[]'])('algo que no se entiende no estorba: %s', (stored) => {
    localStorage.setItem('recetas.draft.r', stored)
    expect(readDraft('r')).toBeNull()
  })
})

it('los identificadores son UUIDv7 y salen en orden', async () => {
  const first = uuid7()
  await new Promise((resolve) => setTimeout(resolve, 3))
  const second = uuid7()
  expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  expect(first < second).toBe(true)
  expect(Math.abs(parseInt(first.replace('-', '').slice(0, 12), 16) - Date.now())).toBeLessThan(5000)
})

it('se busca sin distinguir tildes ni mayúsculas', () => {
  expect(fold(' Azúcar GLASÉ ')).toBe('azucar glase')
  expect(matches('Pimentón', 'PIMENTON')).toBe(true)
  expect(matches('Pimentón', 'pimienta')).toBe(false)
})
