import { describe, expect, it } from 'vitest'
import type { Photo } from '@/api/types'
import { photoAttrs } from './photos'

const photo = (width: number, height: number): Photo => ({
  ...{ id: 'f', alt: null, width, height },
  urls: { small: '/s', medium: '/m', large: '/l' },
})

describe('photoAttrs', () => {
  it('dice el ancho de cada tamaño: el límite es el del lado más largo', () => {
    expect(photoAttrs(photo(2048, 1024), '50vw')).toMatchObject({
      ...{ src: '/m', srcset: '/s 640w, /m 1280w, /l 2048w', sizes: '50vw', width: 2048, height: 1024 },
    })
    expect(photoAttrs(photo(1024, 2048), '50vw').srcset).toBe('/s 320w, /m 640w, /l 1024w')
  })

  it('una foto pequeña no se agranda', () => {
    expect(photoAttrs(photo(800, 600), '50vw').srcset).toBe('/s 640w, /m 800w, /l 800w')
  })
})
