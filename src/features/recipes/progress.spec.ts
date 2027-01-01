import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import type { Recipe } from '@/api/types'
import { useProgress } from './progress'

const recipe = (id: string, version = 1) => ({ id, version }) as Recipe
const open = (value: Recipe) => effectScope().run(() => useProgress(shallowRef(value)))!

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => vi.useRealTimers())

async function start() {
  const { done, factor } = open(recipe('a'))
  done.add('paso')
  factor.value = 2
  await nextTick()
}

it('recuerda lo hecho y las raciones de cada receta', async () => {
  await start()
  const again = open(recipe('a'))
  expect([...again.done]).toEqual(['paso'])
  expect(again.factor.value).toBe(2)
  const other = open(recipe('b'))
  expect(other.done.size).toBe(0)
  expect(other.factor.value).toBe(1)
})

it('empieza de cero si la receta ha cambiado o ha pasado medio día', async () => {
  await start()
  expect(open(recipe('a', 2)).done.size).toBe(0)
  vi.advanceTimersByTime(13 * 60 * 60 * 1000)
  expect(open(recipe('a')).done.size).toBe(0)
})

it('no guarda nada si no hay nada hecho, y aguanta un almacenamiento estropeado', async () => {
  await start()
  const { done, factor } = open(recipe('a'))
  done.clear()
  factor.value = 1
  await nextTick()
  expect(localStorage.getItem('recetas.progress')).toBe('{}')
  localStorage.setItem('recetas.progress', '{roto')
  expect(open(recipe('a')).done.size).toBe(0)
})

it('al pasar a otra receta no mezcla lo de una con la otra', async () => {
  const current = shallowRef<Recipe | null>(recipe('a'))
  const { done } = effectScope().run(() => useProgress(current))!
  done.add('paso')
  await nextTick()
  current.value = recipe('b')
  await nextTick()
  expect(done.size).toBe(0)
  current.value = recipe('a')
  await nextTick()
  expect([...done]).toEqual(['paso'])
})
