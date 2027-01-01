/** Clave de traducción y valores para una duración: «45 min», «2 h», «1 h 20 min». */
export function duration(minutes: number): { key: string; values: { h: number; m: number } } {
  const values = { h: Math.floor(minutes / 60), m: minutes % 60 }
  const key = values.h === 0 ? 'minutes' : values.m === 0 ? 'hours' : 'hoursMinutes'
  return { key: `recipes.${key}`, values }
}
