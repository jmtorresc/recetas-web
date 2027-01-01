/** Un día como AAAA-MM-DD, el de quien mira: `toISOString()` daría el de Greenwich. */
export function isoDay(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/** «3 de diciembre de 2026». `new Date('2026-12-03')` sería la medianoche de Greenwich: en América, el día 2. */
export function dayText(day: string, locale: string): string {
  const [year, month, date] = day.split('-').map(Number)
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date(year!, month! - 1, date))
}
