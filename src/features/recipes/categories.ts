import {
  mdiCarrot,
  mdiCheese,
  mdiCupcake,
  mdiFish,
  mdiFoodSteak,
  mdiGlassCocktail,
  mdiPasta,
  mdiPotMix,
  mdiSilverwareForkKnife,
} from '@mdi/js'

interface CategoryStyle {
  icon: string
  /** Degradado de la portada de una receta sin foto. */
  colors: [string, string]
}

/** La API manda una clave (`icon`) y cada aplicación la traduce a lo suyo (docs/modelo-datos.md). */
const STYLES: Record<string, CategoryStyle> = {
  appetizer: { icon: mdiCheese, colors: ['#6f7fa8', '#a9b4d3'] },
  'first-course': { icon: mdiPasta, colors: ['#414d77', '#7786ad'] },
  meat: { icon: mdiFoodSteak, colors: ['#7c5f7d', '#b795ab'] },
  fish: { icon: mdiFish, colors: ['#3f6485', '#86aac6'] },
  dessert: { icon: mdiCupcake, colors: ['#a06b88', '#d1b9c6'] },
  drink: { icon: mdiGlassCocktail, colors: ['#4c6f86', '#9fc0cb'] },
  sauce: { icon: mdiPotMix, colors: ['#8a5a63', '#c79a9d'] },
  'side-dish': { icon: mdiCarrot, colors: ['#5b7a72', '#a3bfb2'] },
}

/** Los iconos que conocen todas las aplicaciones. */
export const CATEGORY_ICONS = Object.keys(STYLES)

const FALLBACK: CategoryStyle = { icon: mdiSilverwareForkKnife, colors: ['#59617f', '#a3abc6'] }

export function categoryStyle(icon: string | null | undefined): CategoryStyle {
  // Solo los de la lista: «constructor» también es una clave de cualquier objeto
  return icon && Object.hasOwn(STYLES, icon) ? STYLES[icon]! : FALLBACK
}
