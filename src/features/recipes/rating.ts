/** Una valoración media: «4,3». */
export const ratingText = (average: number, locale: string): string =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(average)
