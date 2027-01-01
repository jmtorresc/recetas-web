import { enableAutoUnmount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick, reactive, ref } from 'vue'
import type { RecipeIngredient, RecipeSummary } from '@/api/types'
import { button, render } from '@/testing/render'
import IngredientList from './IngredientList.vue'
import RecipeCard from './RecipeCard.vue'
import SearchField from './SearchField.vue'
import ServingsStepper from './ServingsStepper.vue'
import StarRating from './StarRating.vue'

enableAutoUnmount(afterEach)
beforeEach(() => setActivePinia(createPinia()))

describe('las raciones', () => {
  const stepper = (servings: number | null, modelValue = 1) => render(ServingsStepper, { servings, modelValue })
  /** Pulsa los botones uno detrás de otro y devuelve por cuánto queda multiplicada la receta en cada paso. */
  async function press(wrapper: ReturnType<typeof stepper>, ...names: string[]) {
    for (const name of names) {
      button(name).click()
      await nextTick()
    }
    return wrapper.emitted('update:modelValue')!.map(([factor]) => factor)
  }

  it('van de una en una, y nunca por debajo de una ni por encima de 99', async () => {
    const wrapper = stepper(4)
    expect(wrapper.get('output').text()).toBe('4 raciones')
    expect(await press(wrapper, 'Una ración más', 'Una ración menos', 'Una ración menos')).toEqual([5 / 4, 1, 3 / 4])
    expect(wrapper.get('output').text()).toBe('3 raciones')
    wrapper.unmount()

    const fewest = stepper(4, 1 / 4)
    expect(button('Una ración menos').disabled).toBe(true)
    expect(button('Una ración más').disabled).toBe(false)
    fewest.unmount()

    stepper(4, 99 / 4)
    expect(button('Una ración más').disabled).toBe(true)
  })

  it('si la receta no dice para cuántos es, se multiplica', async () => {
    const wrapper = stepper(null)
    expect(wrapper.get('output').text()).toBe('× 1')
    expect(await press(wrapper, 'Más cantidad', 'Menos cantidad', 'Menos cantidad')).toEqual([1.5, 1, 0.5])
    expect(button('Menos cantidad').disabled).toBe(true)
    wrapper.unmount()

    stepper(null, 10)
    expect(button('Más cantidad').disabled).toBe(true)
  })
})

describe('los ingredientes', () => {
  const line = (id: string, text: string, quantity: number | null, section: string | null = null) =>
    ({ id, text, quantity, section, unit: null, ingredient: null, note: null }) as RecipeIngredient
  const list = (factor: number, ingredients: RecipeIngredient[]) => {
    const progress = { done: reactive(new Set<string>()), factor: ref(factor) }
    return { progress, wrapper: render(IngredientList, { ingredients, progress }) }
  }

  it('van por grupos, y un grupo que se repite más abajo no se junta con el primero', () => {
    const { wrapper } = list(1, [
      line('a', '2 huevos', 2, 'Masa'),
      line('b', '100 g de harina', 100, 'Masa'),
      line('c', '1 manzana', 1, 'Relleno'),
      line('d', 'Azúcar', null, 'Masa'),
    ])
    expect(wrapper.findAll('h3').map((title) => title.text())).toEqual(['Masa', 'Relleno', 'Masa'])
    expect(wrapper.findAll('ul').map((group) => group.findAll('li').length)).toEqual([2, 1, 1])
  })

  it('las que no se pueden recalcular dicen por cuánto multiplicar', () => {
    const { wrapper } = list(2, [line('a', '2 huevos', 2), line('b', '2 ó 3 manzanas', null)])
    const [eggs, apples] = wrapper.findAll('li').map((item) => item.text())
    expect(eggs).toBe('4 huevos')
    expect(apples).toContain('2 ó 3 manzanas')
    expect(apples).toContain('multiplicado por 2')
    expect(wrapper.text()).toContain('no se han podido recalcular')
  })

  it('con las cantidades de la receta no hay nada que avisar', () => {
    const { wrapper } = list(1, [line('b', '2 ó 3 manzanas', null)])
    expect(wrapper.text()).toBe('2 ó 3 manzanas')
  })

  it('se marcan y se desmarcan', async () => {
    const { wrapper, progress } = list(1, [line('a', '2 huevos', 2)])
    await wrapper.get('input').setValue(true)
    expect([...progress.done]).toEqual(['a'])
    expect(wrapper.get('li').classes()).toContain('is-done')
    await wrapper.get('input').setValue(false)
    expect(progress.done.size).toBe(0)
  })
})

describe('las estrellas', () => {
  it('se eligen, y pulsar la elegida la quita', async () => {
    const wrapper = render(StarRating, { modelValue: 3, label: 'Tu valoración' })
    const stars = wrapper.findAll('input')
    expect(stars.map((star) => star.attributes('aria-label'))).toEqual([
      '1 estrella',
      '2 estrellas',
      '3 estrellas',
      '4 estrellas',
      '5 estrellas',
    ])
    expect(stars.map((star) => star.element.checked)).toEqual([false, false, true, false, false])
    await stars[4]!.setValue(true)
    await wrapper.setProps({ modelValue: 5 })
    await stars[4]!.trigger('click')
    expect(wrapper.emitted('update:modelValue')).toEqual([[5], [null]])
  })
})

describe('la tarjeta', () => {
  const card = (more: Partial<RecipeSummary>) =>
    render(RecipeCard, {
      recipe: {
        ...{ id: 'r1', title: 'Flan', category: null, cover: null, servings: null, prep_minutes: null },
        ...{ cook_minutes: null, average_rating: null, ratings_count: 0 },
        personal: { is_favorite: false, rating: null, notes: null, last_cooked_on: null, times_cooked: 0 },
        ...more,
      },
    })

  it('suma los tiempos y enseña la media con un decimal', () => {
    const text = card({ prep_minutes: 30, cook_minutes: 50, servings: 1, average_rating: 4.3 }).text()
    expect(text).toContain('1 h 20 min')
    expect(text).toContain('1 ración')
    expect(text).toContain('4,3')
  })

  it('sin datos no deja una línea vacía, y con una categoría desconocida tiene portada igualmente', () => {
    const category = { id: 'c', name: 'Conservas', slug: 'conservas', icon: 'preserves' } as RecipeSummary['category']
    const wrapper = card({ category })
    expect(wrapper.find('.recipe-card__facts').exists()).toBe(false)
    expect(wrapper.text()).toContain('Conservas')
    expect(wrapper.find('svg.cover').exists()).toBe(true)
  })
})

describe('el buscador', () => {
  it('busca sin los espacios de los lados y sigue a la dirección', async () => {
    const wrapper = render(SearchField, { value: 'ajo' })
    const input = wrapper.get('input')
    expect(input.element.value).toBe('ajo')
    await input.setValue('  bacalao ')
    await wrapper.trigger('submit')
    expect(wrapper.emitted('search')).toEqual([['bacalao']])

    await wrapper.setProps({ value: '' })
    await nextTick()
    expect(input.element.value).toBe('')
  })
})
