/** Un texto para comparar o buscar: en minúsculas y sin tildes. */
export const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

/** Por orden alfabético, como los catálogos de la API. */
export const byName = (a: { name: string }, b: { name: string }): number =>
  fold(a.name).localeCompare(fold(b.name), 'es')

/** Filtro de los campos con sugerencias de Vuetify, que por sí solo distingue las tildes. */
export const matches = (value: string, query: string): boolean => fold(value).includes(fold(query))
