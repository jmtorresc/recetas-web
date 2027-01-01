/** Lo que se recuerda en este navegador. Sin almacenamiento (modo privado, lleno), dura lo que la pestaña. */
export function read(key: string): string | null {
  try {
    return localStorage.getItem(`recetas.${key}`)
  } catch {
    return null
  }
}

export function write(key: string, value: string): void {
  try {
    localStorage.setItem(`recetas.${key}`, value)
  } catch {
    // No es imprescindible
  }
}

/** Olvida todo lo que empieza por `prefix`. */
export function forgetAll(prefix: string): void {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(`recetas.${prefix}`)) localStorage.removeItem(key)
  } catch {
    // Como en `forget`
  }
}

export function forget(key: string): void {
  try {
    localStorage.removeItem(`recetas.${key}`)
  } catch {
    // Si no se puede escribir, tampoco hay nada guardado
  }
}
