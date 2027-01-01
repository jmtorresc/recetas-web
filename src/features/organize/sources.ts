import { mdiAccountOutline, mdiBookOpenPageVariantOutline, mdiBookmarkOutline, mdiWeb } from '@mdi/js'
import { useI18n } from 'vue-i18n'
import type { SourceType } from '@/api/types'

/** De quién o de dónde es una receta, con el icono de cada cosa. */
const ICONS: Record<SourceType, string> = {
  person: mdiAccountOutline,
  book: mdiBookOpenPageVariantOutline,
  web: mdiWeb,
  other: mdiBookmarkOutline,
}
export const SOURCE_TYPES = Object.keys(ICONS) as SourceType[]

/** Un tipo que esta versión de la web no conoce va con el icono de los demás y sin nombre. */
export const sourceIcon = (type: string): string => ICONS[type as SourceType] ?? ICONS.other

export function useSourceTypeName(): (type: string) => string {
  const i18n = useI18n()
  return (type) => (i18n.te(`organize.types.${type}`) ? i18n.t(`organize.types.${type}`) : '')
}
