import type { Photo } from '@/api/types'

/** Lo que mide como mucho el lado más largo de cada tamaño (`Image.urls`, docs/api.md). */
const SIDES = { small: 640, medium: 1280, large: 2048 } as const

/**
 * Los atributos de la <img> de una foto. El navegador coge el tamaño que le basta según lo que vaya a
 * ocupar en la página, que se dice en `sizes`.
 */
export function photoAttrs({ width, height, urls }: Photo, sizes: string) {
  const longest = Math.max(width, height)
  const srcset = (['small', 'medium', 'large'] as const)
    .map((size) => `${urls[size]} ${Math.round(width * Math.min(1, SIDES[size] / longest))}w`)
    .join(', ')
  return { src: urls.medium, srcset, sizes, width, height, decoding: 'async' as const }
}
