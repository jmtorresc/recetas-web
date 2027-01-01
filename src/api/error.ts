import type { Problem } from './types'

/**
 * Error de una petición a la API (RFC 9457, docs/api.md#errores). La aplicación decide por `code` y
 * enseña `message`, que ya viene escrito para la persona y en su idioma.
 */
export class ApiError extends Error {
  constructor(
    /** Estado HTTP; 0 si no ha habido respuesta. */
    public readonly status: number,
    /** `offline` es de la web: no se ha podido llegar al servidor. */
    public readonly code: string,
    message: string,
    /** Mensajes de cada campo, por su ruta (`ingredients.0.text`). */
    public readonly errors: Record<string, string[]> = {},
    /** Segundos que pide esperar el servidor (`Retry-After`). */
    public readonly retryAfter: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }

  get offline(): boolean {
    return this.code === 'offline'
  }

  static async from(response: Response): Promise<ApiError> {
    const problem = (await response.json().catch(() => ({}))) as Partial<Problem>
    const retryAfter = Number.parseInt(response.headers.get('Retry-After') ?? '', 10)
    return new ApiError(
      response.status,
      problem.code ?? 'unknown',
      problem.detail ?? '',
      problem.errors ?? {},
      Number.isNaN(retryAfter) ? null : retryAfter,
    )
  }
}
