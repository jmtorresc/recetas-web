import { useI18n } from 'vue-i18n'
import { ApiError } from '@/api/error'

/** Texto de un error para la persona: el que manda la API o, si no hay, uno de la web. */
export function useErrorText(): (error: unknown) => string {
  const { t } = useI18n()
  return (error) => {
    if (!(error instanceof ApiError)) return t('errors.generic')
    if (error.offline) return t('errors.offline')
    if (error.code === 'too_many_requests' && error.retryAfter) return t('errors.tooMany', error.retryAfter)
    return error.message || t('errors.generic')
  }
}
