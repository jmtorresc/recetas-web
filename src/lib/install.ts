import { shallowRef } from 'vue'

/** El aviso de que la web se puede instalar. No está en los tipos del DOM: solo lo mandan Chrome y los que salen de él. */
interface InstallPrompt extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/** Con qué instalar la web, si el navegador lo permite y no está ya instalada. */
export const installPrompt = shallowRef<InstallPrompt | null>(null)

/** Llega una sola vez y nada más abrir la página, así que se escucha desde el principio. */
export function listenForInstall(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    // Se ofrece en el menú de la cuenta, no con una barra encima de la página
    event.preventDefault()
    installPrompt.value = event as InstallPrompt
  })
  window.addEventListener('appinstalled', () => (installPrompt.value = null))
}

export async function install(): Promise<void> {
  const prompt = installPrompt.value
  // Solo se puede enseñar una vez
  installPrompt.value = null
  await prompt?.prompt()
}
