import { nextTick, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'

/** `splice` sin tocar la lista original. */
export function spliced<T>(list: readonly T[], index: number, remove: number, ...added: T[]): T[] {
  return [...list.slice(0, index), ...added, ...list.slice(index + remove)]
}

/** Lo común a las dos listas del editor: mover, quitar y añadir filas sin perder el foco. */
export function useRows<T extends { key: string }>(rows: Ref<T[]>, root: Ref<HTMLElement | null>) {
  const { t } = useI18n()
  /** Lo que se dice a un lector de pantalla al mover una fila. */
  const announcement = ref('')

  async function focus(key: string | undefined, part: 'field' | 'handle' = 'field'): Promise<void> {
    await nextTick()
    const row = root.value?.querySelector(`[data-key="${key}"]`)
    if (part === 'handle') row?.querySelector<HTMLElement>('.row-handle')?.focus()
    else {
      const field = row?.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
      field?.focus()
      field?.setSelectionRange(field.value.length, field.value.length)
    }
  }

  function insert(index: number, ...added: T[]): void {
    rows.value = spliced(rows.value, index, 0, ...added)
    void focus(added.at(-1)?.key)
  }

  function remove(index: number): void {
    rows.value = spliced(rows.value, index, 1)
    void focus(rows.value[Math.max(index - 1, 0)]?.key)
  }

  function move(index: number, by: -1 | 1): void {
    const to = index + by
    const row = rows.value[index]
    if (!row || to < 0 || to >= rows.value.length) return
    rows.value = spliced(spliced(rows.value, index, 1), to, 0, row)
    announcement.value = t('editor.moved', { n: to + 1, total: rows.value.length })
    void focus(row.key, 'handle')
  }

  return { announcement, focus, insert, remove, move }
}

/** Intro, para pasar a la fila siguiente. Con un teclado de composición, Intro elige la palabra. */
export const isEnter = (event: KeyboardEvent): boolean => event.key === 'Enter' && !event.shiftKey && !event.isComposing
