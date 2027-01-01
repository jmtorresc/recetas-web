import type { RecipeIngredient } from '@/api/types'

/**
 * Recalcula las líneas de ingrediente para otra cantidad de raciones.
 *
 * El texto lo ha escrito una persona («1 vaso pequeño de leche», «125 gr. (5 cucharadas) de azúcar») y
 * solo se reescribe si el resultado es seguro. Si no, se deja como está y se dice por cuánto hay que
 * multiplicarlo: nunca una cantidad falsa.
 */
export interface ScaledLine {
  text: string
  /** La línea no se ha podido reescribir: hay que multiplicarla entera. */
  multiply: boolean
}

type Line = Pick<RecipeIngredient, 'text' | 'quantity' | 'unit'>

const WORDS: Record<string, number> = {
  ...{ un: 1, una: 1, uno: 1, medio: 0.5, media: 0.5, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 },
  ...{ ocho: 8, diez: 10, doce: 12 },
}
const GLYPHS: Record<string, number> = { '¼': 0.25, '⅓': 1 / 3, '½': 0.5, '⅔': 2 / 3, '¾': 0.75 }
const GLYPH = `[${Object.keys(GLYPHS).join('')}]`
const NUMBER = [
  `\\d+\\s*${GLYPH}`,
  '\\d+\\s+(?:y\\s+)?\\d/\\d',
  '\\d+\\s+y\\s+medi[oa](?!\\p{L})',
  '\\d/\\d',
  GLYPH,
  '\\d{1,3}(?:\\.\\d{3})+',
  '\\d+(?:[.,]\\d+)?',
  `(?:${Object.keys(WORDS).join('|')})(?!\\p{L})`,
].join('|')
const LEADING = new RegExp(`^(${NUMBER})(?![\\d/])\\s*(.*)$`, 'isu')
/** «Un poco de sal» no es una cantidad. */
const ANY_NUMBER = new RegExp(`(?<!\\p{L})(?!un\\s+p(?:oco|oquito|elín))(?:${NUMBER})`, 'iu')
/** El tamaño de cada pieza no cambia con las raciones: «2 latas de 200 gr», «1 redondo de 1,5 kg». */
const SIZE = new RegExp(`^(\\p{L}+\\.?\\s+de\\s+)(?:${NUMBER})`, 'iu')
/** Tras el nombre no hay un adjetivo que también tendría que concordar («1 vaso pequeño»). */
const STANDS_ALONE = /^\.?\s*$|^\s*[,(]|^\.?\s+(?:de|del|con|en|para|sin|al|a|por)\s/iu

export function scaleLine(line: Line, factor: number, locale: string): ScaledLine {
  const asWritten = { text: line.text, multiply: ANY_NUMBER.test(line.text) }
  if (factor === 1) return { text: line.text, multiply: false }
  const [, written, rest] = LEADING.exec(line.text.trim()) ?? []
  // La API ya ha entendido la línea: si aquí se lee otra cantidad, no se toca
  if (line.quantity === null || !written || Math.abs(valueOf(written) - line.quantity) > 0.005) return asWritten

  // «125 gr. (5 cucharadas)»: habría que cambiar también la segunda cantidad
  if (ANY_NUMBER.test(rest!.replace(SIZE, '$1'))) return asWritten

  const quantity = line.quantity * factor
  const noun = agree(rest!, line, quantity)
  return noun === null
    ? asWritten
    : { text: `${formatQuantity(quantity, locale, line.unit)} ${noun}`.trim(), multiply: false }
}

const ONLY_NUMBER = new RegExp(`^(?:${NUMBER})$`, 'iu')

/** La cantidad escrita en un campo: «1,5», «1/2» o «1 ½». El punto es siempre decimal. */
export function readQuantity(text: string): number | null {
  const written = text.trim().replace(/^(\d+)\.(\d+)$/, '$1,$2')
  return ONLY_NUMBER.test(written) ? valueOf(written) || null : null
}

function valueOf(written: string): number {
  const text = written.toLowerCase()
  if (text in WORDS) return WORDS[text]!
  if (/^\d{1,3}(\.\d{3})+$/.test(text)) return Number(text.replaceAll('.', ''))
  const half = /y\s+medi[oa]$/.test(text) ? 0.5 : 0
  const [, top, bottom] = /(\d)\/(\d)$/.exec(text) ?? []
  const fraction = top && bottom ? Number(top) / Number(bottom) : (GLYPHS[text.at(-1)!] ?? half)
  const whole = /^(\d+(?:[.,]\d+)?)(?![/\d])/.exec(text)?.[1]
  return Number(whole?.replace(',', '.') ?? 0) + fraction
}

/** Lo que sigue al número, en singular o plural según la cantidad nueva; null si no es seguro. */
function agree(rest: string, { quantity, unit }: Line, scaled: number): string | null {
  const singular = scaled <= 1
  if (singular === quantity! <= 1) return rest
  const [, word, after] = /^(\p{L}+)(.*)$/su.exec(rest) ?? []
  if (!word) return null
  // «gr», «kg.» o «l» no tienen plural
  if (unit && word.length <= 3 && word.toLowerCase() !== 'de') return rest
  if (!STANDS_ALONE.test(after!)) return null

  const written = word.toLowerCase()
  const next =
    unit?.plural && [unit.name, unit.plural].includes(written)
      ? singular
        ? unit.name
        : unit.plural
      : singular
        ? toSingular(written)
        : toPlural(written)
  return next && next + after!
}

function toPlural(word: string): string | null {
  if (word === 'de') return null
  if (/[aeiouáéó]$/.test(word)) return `${word}s`
  if (/[áéíó]n$/.test(word)) return `${word.slice(0, -2)}${word.at(-2)!.normalize('NFD')[0]}nes`
  if (word.endsWith('z')) return `${word.slice(0, -1)}ces`
  return /[lrdn]$/.test(word) ? `${word}es` : null
}

/** Solo lo que no admite duda: «limones» sería «limón», pero «tomates» es «tomate». */
function toSingular(word: string): string | null {
  return /\p{L}{2}[ao]s$/u.test(word) ? word.slice(0, -1) : null
}

/** «½», «1¼», «2,5» o «350»: fracciones para lo que se cuenta y decimales para lo que se pesa o se mide. */
export function formatQuantity(value: number, locale: string, unit?: RecipeIngredient['unit']): string {
  const format = (digits: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(value)
  if (unit?.symbol && unit.base_factor) return format(unit.base_factor === 1 && value >= 10 ? 0 : 2)

  const whole = Math.floor(value + 0.02)
  const part = value - whole
  if (Math.abs(part) <= 0.02 && whole > 0) return String(whole)
  const glyph = Object.entries(GLYPHS).find(([, size]) => Math.abs(size - part) <= 0.02)?.[0]
  if (glyph) return `${whole || ''}${glyph}`
  return format(value >= 10 ? 0 : value < 0.1 ? 2 : 1)
}
