import type { Recipe } from '@/api/types'
import { fold } from '@/lib/text'

/**
 * El buscador de las recetas guardadas, para cuando no se llega a la API. Casa lo mismo que el suyo
 * (docs/modelo-datos.md#búsqueda): todas las palabras, sin mirar tildes ni mayúsculas, y también en plural o en
 * singular. El título y los ingredientes, además, casan mientras se escribe la palabra. Son las reglas de las
 * otras aplicaciones (Desktop/core/src/search.rs y Search.kt en Android): un cambio va a las tres.
 */

/** Lo que cuenta encontrar una palabra en el título, en los ingredientes o en lo demás. */
const WEIGHTS = [16, 4, 1]

/** Palabras que casi todas las recetas llevan: no se buscan, salvo que no se haya escrito otra cosa. */
const COMMON = new Set('a al con de del e el en la las lo los o para por que se sin su un una y'.split(' '))

const words = (text: string): string[] =>
  fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)

/** Sin el plural ni la última vocal: «tomates» y «tomate» son «tomat»; «arroces» y «arroz», «arroc». */
function root(word: string): string {
  const singular = word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word
  const stem = singular.length > 3 && /[aeo]$/.test(singular) ? singular.slice(0, -1) : singular
  return stem.replace(/z$/, 'c')
}

/** Las palabras de cada parte y, en mayúsculas, sus raíces. */
export const searchable = (...parts: string[]): string[] =>
  parts.map(
    (part) =>
      ` ${words(part)
        .map((word) => `${word} ${root(word).toUpperCase()} `)
        .join('')}`,
  )

const partsOf = ({ title, description, ingredients, steps }: Recipe): string[] =>
  searchable(
    title,
    ingredients.map(({ text }) => text).join(' '),
    [description, ...steps.map(({ text }) => text)].join(' '),
  )

/** Las palabras que se buscan de lo que se ha escrito. */
function wantedWords(text: string): string[] {
  const all = words(text)
  const wanted = all.filter((word) => !COMMON.has(word))
  return wanted.length ? wanted : all
}

/** Un texto partido en trozos: los que casan con lo que se busca y los que no. */
export function highlight(text: string, q: string): { text: string; found: boolean }[] {
  const wanted = wantedWords(q).map((word) => ({ start: word, stem: root(word) }))
  return text
    .split(/([\p{L}\p{N}\p{M}]+)/u)
    .filter(Boolean)
    .map((piece) => {
      const word = fold(piece)
      return { text: piece, found: wanted.some(({ start, stem }) => word.startsWith(start) || root(word) === stem) }
    })
}

/** Cuánto se parece algo a lo que se busca: `null` si le falta alguna palabra. */
export function scorer(text: string): ((parts: string[]) => number | null) | null {
  const terms = wantedWords(text).map((word) => [` ${word}`, ` ${root(word).toUpperCase()} `] as const)
  // Solo signos: no hay nada que buscar
  if (!terms.length) return null
  return (parts) => {
    let score = 0
    for (const [start, stem] of terms) {
      const found = parts.reduce((sum, part, index) => {
        const weight = WEIGHTS[index]!
        if (part.includes(stem)) return sum + weight * 2
        // Entera vale más que a medias, para que «sal» no dé antes la salsa que la sal
        return weight > 1 && part.includes(start) ? sum + weight : sum
      }, 0)
      if (!found) return null
      score += found
    }
    return score
  }
}

/** Las que casan con lo que se busca, con lo que se parece cada una. */
export function search(recipes: Recipe[], text: string): Map<Recipe, number> {
  const score = scorer(text)
  const found = new Map<Recipe, number>()
  for (const recipe of score ? recipes : []) {
    const value = score!(partsOf(recipe))
    if (value !== null) found.set(recipe, value)
  }
  return found
}
