import type { components, operations, paths } from './schema'

/** Nombres cortos para los tipos del contrato (Api/openapi/v1.json, `npm run api:types`). */
type Schemas = components['schemas']

export type Account = Schemas['Account']
export type Category = Schemas['Category']
export type Difficulty = Schemas['Difficulty']
export type Ingredient = Schemas['Ingredient']
export type IngredientList = Schemas['IngredientList']
export type IngredientLine = IngredientList['ingredients'][number]
export type PageMeta = Schemas['PageMeta']
/** `Image` ya es de los navegadores. */
export type Photo = Schemas['Image']
/** Lo que la cuenta tiene apuntado de una receta. */
export type Personal = Schemas['RecipePersonal']
export type Problem = Schemas['Problem']
export type Recipe = Schemas['Recipe']
export type RecipeIngredient = Schemas['RecipeIngredient']
export type RecipeSummary = Schemas['RecipeSummary']
/** Lo que se envía al crear una receta o al cambiarla entera. */
export type RecipeBody = Schemas['RecipeCreate']
export type Source = Schemas['Source']
export type SourceType = Schemas['SourceType']
export type Tag = Schemas['Tag']
export type Unit = Schemas['Unit']

export type RecipeQuery = NonNullable<paths['/recipes']['get']['parameters']['query']>
export type RecipeSort = NonNullable<RecipeQuery['sort']>

export type ServerConfig = Content<operations['config.show']>['data']

/** Cuerpo de la respuesta 200 de una operación. */
type Content<O> = O extends { responses: { 200: { content: { 'application/json': infer Body } } } } ? Body : never

export interface Page<T> {
  data: T[]
  meta: PageMeta
}
