import { computed, type ComputedRef } from 'vue'
import { useAuthStore } from '@/features/auth/store'
import { useConnectionStore } from '@/stores/connection'

/** Sin conexión, o hasta recuperar la sesión al volver, las recetas se leen pero no se cambian. */
export function useReadOnly(): ComputedRef<boolean> {
  const auth = useAuthStore()
  const connection = useConnectionStore()
  return computed(() => connection.offline || auth.status === 'offline')
}
