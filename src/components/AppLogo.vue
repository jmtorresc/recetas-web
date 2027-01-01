<script setup lang="ts">
// El emblema de la tarjeta #40. Va como <img> y no en línea para que los id de sus degradados no
// choquen si aparece dos veces en la página.
import logo from '@/assets/recetas.svg'

const { size = 36 } = defineProps<{ size?: number }>()
</script>

<template>
  <img :src="logo" :width="size" :height="size" alt="" draggable="false" class="flex-shrink-0" />
</template>
