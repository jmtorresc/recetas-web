<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Account } from '@/api/types'

/** La foto de la cuenta o, si no tiene o no se puede cargar, sus iniciales. Al lado va siempre el nombre. */
const props = defineProps<{ account: Account; size: number }>()

const failed = ref(false)
watch(
  () => props.account.avatar_url,
  () => (failed.value = false),
)

/** «Ana María López» → «AL». */
const initials = computed(() => {
  const words = props.account.name.trim().split(/\s+/)
  return [words[0], words.length > 1 ? words.at(-1) : ''].map((word) => word?.charAt(0).toUpperCase()).join('')
})
</script>

<template>
  <v-avatar color="accent" :size="size" class="initials" aria-hidden="true">
    <img
      v-if="account.avatar_url && !failed"
      :src="account.avatar_url"
      alt=""
      :width="size"
      :height="size"
      @error="failed = true"
    />
    <template v-else>{{ initials }}</template>
  </v-avatar>
</template>

<style scoped>
.initials {
  color: #161a2b !important;
  font-size: 0.9rem;
  font-weight: 700;
}

.initials img {
  object-fit: cover;
}
</style>
