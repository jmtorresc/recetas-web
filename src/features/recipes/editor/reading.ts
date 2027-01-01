import { api } from '@/api/http'
import type { IngredientList } from '@/api/types'
import type { LineRow } from './form'

/** Lo que la API entiende de una lista de ingredientes escrita a mano. No guarda nada. */
export const readList = async (text: string): Promise<IngredientList> =>
  (await api<{ data: IngredientList }>('/ingredients/parse', { method: 'POST', body: { text } })).data

/** El texto por el que ya se está preguntando, de cada línea. */
const reading = new WeakMap<LineRow, string>()

/**
 * Pone al día la cantidad, la unidad y el ingrediente de una línea si su texto ha cambiado. Los que
 * tenía se quitan antes de preguntar: ya no son los suyos. Si falla, se vuelve a intentar al guardar.
 */
export async function readLine(row: LineRow): Promise<void> {
  const text = row.text.trim()
  // Intro termina la línea y además le quita el foco: no se pregunta dos veces por lo mismo
  if (text === row.read.trim() || reading.get(row) === text) return
  reading.set(row, text)
  Object.assign(row, { quantity: null, unit_id: null, ingredient_id: null })
  const [line] = text
    ? await readList(text).then(
        ({ ingredients }) => ingredients,
        () => [undefined],
      )
    : [undefined]
  if (reading.get(row) === text) reading.delete(row)
  if (row.text.trim() !== text || (text && !line)) return
  Object.assign(row, {
    read: text,
    quantity: line?.quantity ?? null,
    unit_id: line?.unit_id ?? null,
    ingredient_id: line?.ingredient_id ?? null,
  })
}
