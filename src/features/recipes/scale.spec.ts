import { describe, expect, it } from 'vitest'
import type { RecipeIngredient } from '@/api/types'
import { formatQuantity, scaleLine } from './scale'

type Unit = NonNullable<RecipeIngredient['unit']>
const unit = (name: string, plural: string, symbol: string | null = null, base_factor: number | null = null): Unit => ({
  ...{ id: name, name, plural, symbol, base_factor },
  ...{ kind: symbol ? 'mass' : 'count', position: 0 },
})
const G = unit('gramo', 'gramos', 'g', 1)
const KG = unit('kilo', 'kilos', 'kg', 1000)
const L = unit('litro', 'litros', 'l', 1000)
const SPOON = unit('cucharada', 'cucharadas', null, 15)
const GLASS = unit('vaso', 'vasos')
const TIN = unit('lata', 'latas')
const BRICK = unit('brick', 'bricks')

const scale = (text: string, quantity: number | null, factor: number, of: Unit | null = null) => {
  const { text: result, multiply } = scaleLine({ text, quantity, unit: of }, factor, 'es')
  return multiply ? `${result} (×)` : result
}

describe('líneas que se reescriben', () => {
  it.each([
    ['150 gr de margarina', 150, G, 2, '300 gr de margarina'],
    ['25 gr. de mantequilla', 25, G, 1.25, '31 gr. de mantequilla'],
    ['1 kg. de cerezas', 1, KG, 2, '2 kg. de cerezas'],
    ['1,500 kg. Azúcar glass', 1.5, KG, 0.5, '0,75 kg. Azúcar glass'],
    ['1/2 litro de leche', 0.5, L, 2, '1 litro de leche'],
    ['1/2 litro de leche', 0.5, L, 4, '2 litros de leche'],
    ['8 huevos', 8, null, 1.5, '12 huevos'],
    ['2 cucharadas de perejil picado', 2, SPOON, 0.5, '1 cucharada de perejil picado'],
    ['1 cucharada de queso rallado', 1, SPOON, 0.5, '½ cucharada de queso rallado'],
    ['1 ½ vasos de leche', 1.5, GLASS, 2, '3 vasos de leche'],
    ['1 1/2 vasos de leche', 1.5, GLASS, 2, '3 vasos de leche'],
    ['1 y medio vasos de leche', 1.5, GLASS, 2, '3 vasos de leche'],
    ['Media copa de vino blanco', 0.5, unit('copa', 'copas'), 3, '1½ copas de vino blanco'],
    ['10cucharadas de aceite', 10, SPOON, 2, '20 cucharadas de aceite'],
    ['1.000 gr de harina', 1000, G, 1.5, '1500 gr de harina'],
    ['un chorro de aceite de oliva', 1, null, 2, '2 chorros de aceite de oliva'],
    ['1 limón.', 1, null, 3, '3 limones.'],
    ['1 calabacín', 1, null, 2, '2 calabacines'],
    ['1 nuez', 1, null, 2, '2 nueces'],
    ['2 huevos', 2, null, 0.5, '1 huevo'],
    ['3 huevos', 3, null, 0.5, '1½ huevos'],
    // El tamaño de cada pieza no cambia
    ['1 redondo de 1,5 Kg.', 1, null, 2, '2 redondos de 1,5 Kg.'],
    ['Un brick de ½ litro de leche', 1, BRICK, 2, '2 bricks de ½ litro de leche'],
  ])('%s', (text, quantity, of, factor, expected) => {
    expect(scale(text, quantity, factor, of)).toBe(expected)
  })
})

describe('líneas que se dejan como están y hay que multiplicar', () => {
  it.each([
    ['125 gr. (5 cucharadas) de azúcar', 125, G],
    ['2 brik de nata para montar o 2 vasos de nata montada', 2, BRICK],
    ['1 cebolla grande', 1, null],
    ['1 brick pequeño de nata líquida', 1, BRICK],
    // Sin cantidad en la API: un intervalo o algo dudoso
    ['2 ó 3 dientes de ajo', null, null],
    ['zumo de un limón', null, null],
    ['Masa de hojaldre (2 planchas)', null, null],
    // La API leyó otra cosa
    ['12 vaso de leche', 0.5, GLASS],
  ])('%s', (text, quantity, of) => {
    expect(scale(text, quantity, 2, of)).toBe(`${text} (×)`)
  })

  it('en singular solo si no hay duda', () => {
    expect(scale('2 tomates', 2, 0.5)).toBe('2 tomates (×)')
    expect(scale('2 latas de atún', 2, 0.5, TIN)).toBe('1 lata de atún')
  })
})

it('sin ninguna cifra no hay nada que multiplicar', () => {
  expect(scale('Sal y pimienta', null, 2)).toBe('Sal y pimienta')
  expect(scale('Aceite de girasol', null, 2)).toBe('Aceite de girasol')
  expect(scale('un poquito de coñac', null, 2)).toBe('un poquito de coñac')
})

it('con las raciones de la receta, el texto es el original', () => {
  expect(scale('1,500 kg. Azúcar glass (1000) (750)', 1.5, 1, KG)).toBe('1,500 kg. Azúcar glass (1000) (750)')
})

it('escribe las cantidades como se dirían en una cocina', () => {
  const shown = [0.25, 1 / 3, 0.5, 1.75, 5 / 6, 2.4, 16.7, 2.999].map((value) => formatQuantity(value, 'es'))
  expect(shown).toEqual(['¼', '⅓', '½', '1¾', '0,8', '2,4', '17', '3'])
  expect(formatQuantity(0.375, 'en', KG)).toBe('0.38')
  expect(formatQuantity(7.5, 'es', G)).toBe('7,5')
})
