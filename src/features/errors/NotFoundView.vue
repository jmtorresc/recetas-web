<script setup lang="ts">
// El servidor tiene la misma página para sus direcciones (Api/resources/views/errors/404.blade.php): un cambio va a las dos
import { mdiChefHat } from '@mdi/js'
import { ref } from 'vue'

/** Cuántas excusas hay en `errors.excuses`: sale una al azar y el botón va pasando las demás. */
const EXCUSES = 6
const excuse = ref(Math.floor(Math.random() * EXCUSES))
</script>

<template>
  <v-container class="not-found fill-height d-flex flex-column align-center justify-center text-center py-8">
    <!-- Un 404 con un plato vacío en el sitio del cero, y los arándanos del emblema: uno se escapa rodando -->
    <svg class="not-found__picture" viewBox="0 0 360 180" aria-hidden="true" focusable="false">
      <text class="not-found__digit" x="62" y="146" text-anchor="middle">4</text>
      <text class="not-found__digit" x="298" y="146" text-anchor="middle">4</text>

      <ellipse class="not-found__shadow" cx="180" cy="160" rx="66" ry="7" />
      <g class="not-found__plate">
        <circle class="not-found__rim" cx="180" cy="92" r="64" />
        <circle class="not-found__well" cx="180" cy="92" r="43" />
        <g class="not-found__crumbs">
          <circle cx="166" cy="80" r="2.2" />
          <circle cx="173" cy="104" r="1.6" />
          <circle cx="194" cy="76" r="1.4" />
          <circle cx="199" cy="101" r="2.4" />
          <circle cx="184" cy="113" r="1.3" />
          <circle cx="158" cy="97" r="1.5" />
        </g>
        <!-- Lo que queda de la rama -->
        <path class="not-found__stem" d="M176 96c6-9 14-13 24-14" />
        <path class="not-found__leaf" d="M198 83c6-8 15-9 21-5-5 7-14 10-21 5z" />
      </g>

      <g class="not-found__berry not-found__berry--still">
        <circle cx="181" cy="98" r="10" />
        <path d="M181 92.5l1.5 3.4 3.7.4-2.8 2.5.8 3.6-3.2-1.9-3.2 1.9.8-3.6-2.8-2.5 3.7-.4z" />
      </g>
      <g class="not-found__berry not-found__berry--rolling">
        <circle cx="232" cy="150" r="9" />
        <path d="M232 145l1.4 3.1 3.4.4-2.6 2.3.7 3.3-2.9-1.7-2.9 1.7.7-3.3-2.6-2.3 3.4-.4z" />
      </g>
    </svg>

    <p class="text-label-large text-medium-emphasis mt-6 mb-1">{{ $t('errors.notFoundCode') }}</p>
    <h1 class="text-headline-small font-weight-bold mb-3">{{ $t('errors.notFoundTitle') }}</h1>
    <p class="not-found__excuse text-body-large mb-2" aria-live="polite">{{ $t(`errors.excuses.${excuse}`) }}</p>
    <p class="text-body-medium text-medium-emphasis mb-6">{{ $t('errors.notFound') }}</p>

    <div class="d-flex flex-wrap justify-center ga-3">
      <v-btn to="/" color="primary" variant="flat">{{ $t('common.back') }}</v-btn>
      <v-btn variant="tonal" :prepend-icon="mdiChefHat" @click="excuse = (excuse + 1) % EXCUSES">
        {{ $t('errors.anotherExcuse') }}
      </v-btn>
    </div>
  </v-container>
</template>

<style scoped>
.not-found__picture {
  width: min(100%, 360px);
  height: auto;
  overflow: visible;
}
.not-found__digit {
  fill: rgb(var(--v-theme-primary));
  font-size: 150px;
  font-weight: 800;
}
.not-found__shadow {
  fill: rgba(var(--v-theme-on-surface), 0.08);
}
.not-found__rim {
  fill: rgb(var(--v-theme-surface));
  stroke: rgba(var(--v-theme-on-surface), 0.28);
  stroke-width: 3;
}
.not-found__well {
  fill: none;
  stroke: rgba(var(--v-theme-on-surface), 0.16);
  stroke-width: 2;
}
.not-found__crumbs {
  fill: rgba(var(--v-theme-on-surface), 0.35);
}
.not-found__stem {
  fill: none;
  stroke: rgb(var(--v-theme-secondary));
  stroke-width: 2.5;
  stroke-linecap: round;
}
.not-found__leaf {
  fill: rgb(var(--v-theme-secondary));
}
/* El borde lo separa del «4» cuando le pasa por delante */
.not-found__berry circle {
  fill: rgb(var(--v-theme-primary));
  stroke: rgb(var(--v-theme-background));
  stroke-width: 2.5;
  paint-order: stroke;
}
.not-found__berry path {
  fill: rgb(var(--v-theme-surface));
  opacity: 0.85;
}
.not-found__berry {
  transform-box: fill-box;
  transform-origin: center;
}
/* El plato se tambalea como recién dejado en la mesa, y un arándano se va rodando y vuelve */
.not-found__plate {
  transform-box: fill-box;
  transform-origin: center;
  animation: not-found-settle 0.9s ease-out;
}
.not-found__berry--rolling {
  animation: not-found-roll 5s ease-in-out infinite;
}
@keyframes not-found-settle {
  0% {
    transform: rotate(-9deg) scale(0.92);
  }
  45% {
    transform: rotate(5deg);
  }
  75% {
    transform: rotate(-2deg);
  }
  100% {
    transform: none;
  }
}
@keyframes not-found-roll {
  0%,
  12% {
    transform: translateX(0) rotate(0);
  }
  50%,
  62% {
    transform: translateX(84px) rotate(540deg);
  }
  100% {
    transform: translateX(0) rotate(0);
  }
}
</style>
