import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  text: string
  color?: 'error' | 'success'
  /** Un botón en el aviso: «Deshacer». */
  action?: { label: string; run: () => void }
  /** Cuánto dura (ms). Con botón, más: hay que leerlo y llegar a pulsarlo. */
  timeout?: number
}

export interface Confirmation {
  title: string
  text?: string
  confirmLabel: string
  /** Lo que se pierde al aceptar: el botón va en rojo. */
  destructive?: boolean
}

/** Avisos y diálogo de confirmación: lo común a todas las pantallas. */
export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  const confirmation = ref<Confirmation | null>(null)
  let answer: ((accepted: boolean) => void) | undefined

  function notify(text: string, color?: Toast['color'], action?: Toast['action']): void {
    toasts.value.push(action ? { text, color, action, timeout: 12_000 } : { text, color })
  }

  /** Pregunta antes de algo que no se puede deshacer: `if (await ui.confirm({…}))`. */
  function confirm(options: Confirmation): Promise<boolean> {
    answer?.(false)
    confirmation.value = options
    return new Promise((resolve) => (answer = resolve))
  }

  function resolveConfirmation(accepted: boolean): void {
    confirmation.value = null
    answer?.(accepted)
    answer = undefined
  }

  return { toasts, confirmation, notify, confirm, resolveConfirmation }
})
