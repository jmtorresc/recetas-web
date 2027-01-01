import { onScopeDispose, ref, toValue, watchEffect, type MaybeRefOrGetter } from 'vue'

/** Título de la pestaña cuando sale de lo que se está viendo y no de la ruta (src/router/index.ts). */
export const pageTitle = ref<string | null>(null)

export function usePageTitle(title: MaybeRefOrGetter<string | null | undefined>): void {
  watchEffect(() => (pageTitle.value = toValue(title) ?? null))
  onScopeDispose(() => (pageTitle.value = null))
}
