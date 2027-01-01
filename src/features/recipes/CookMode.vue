<script setup lang="ts">
import { mdiCheck, mdiChevronLeft, mdiChevronRight, mdiClose, mdiFormatListChecks } from '@mdi/js'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { Recipe } from '@/api/types'
import { canKeepAwake, useWakeLock } from '@/lib/wakeLock'
import IngredientList from './IngredientList.vue'
import type { Progress } from './progress'

/**
 * Modo cocina: un paso cada vez, en grande, para leerlo desde la encimera. La pantalla no se apaga y al
 * avanzar el paso queda hecho.
 */
const { recipe, progress } = defineProps<{ recipe: Recipe; progress: Progress }>()
/** Paso a la vista, desde 1; null, cerrado. Va en la dirección, así que «atrás» ya lo cierra. */
const step = defineModel<number | null>({ required: true })
const emit = defineEmits<{ finished: [] }>()

const open = computed(() => step.value !== null)
/** En el móvil los ingredientes no caben al lado: se cambian por el paso. */
const showIngredients = ref(false)
const total = computed(() => recipe.steps.length)
// Al cerrar, el paso sigue a la vista mientras dura la animación
const shown = ref(1)
/** Hacia dónde se va, para que el paso entre por ese lado. */
const backwards = ref(false)
watch(
  step,
  (value) => {
    if (!value) return
    backwards.value = value < shown.value
    shown.value = value
  },
  { immediate: true },
)
const current = computed(() => recipe.steps[shown.value - 1])

useWakeLock(open)

function go(to: number): void {
  if (to < 1) return
  if (to > shown.value && current.value) progress.done.add(current.value.id)
  showIngredients.value = false
  step.value = to > total.value ? null : to
  if (to > total.value) emit('finished')
}

/** Con el dedo no se termina: sería fácil hacerlo sin querer. */
const swipe = {
  left: () => shown.value < total.value && go(shown.value + 1),
  right: () => go(shown.value - 1),
}

function onKeydown(event: KeyboardEvent): void {
  if (!open.value || event.altKey || event.ctrlKey || event.metaKey) return
  if (event.key === 'ArrowRight' && shown.value < total.value) go(shown.value + 1)
  if (event.key === 'ArrowLeft') go(shown.value - 1)
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <v-dialog
    :model-value="open"
    fullscreen
    :close-on-back="false"
    transition="fade-transition"
    :aria-label="$t('recipe.cookTitle', { title: recipe.title })"
    @update:model-value="step = null"
  >
    <v-card v-if="current" class="cook" color="background" rounded="0">
      <div class="cook__header">
        <v-btn :icon="mdiClose" variant="text" :aria-label="$t('recipe.closeCook')" @click="step = null" />
        <h2 class="cook__title text-title-medium">{{ recipe.title }}</h2>
        <v-btn
          v-if="recipe.ingredients.length"
          class="d-md-none"
          :variant="showIngredients ? 'flat' : 'tonal'"
          color="primary"
          :prepend-icon="mdiFormatListChecks"
          :aria-pressed="showIngredients"
          @click="showIngredients = !showIngredients"
        >
          {{ $t('recipe.ingredients') }}
        </v-btn>
      </div>
      <div class="cook__progress" aria-hidden="true">
        <span v-for="n in total" :key="n" :class="{ 'is-past': n <= shown }" />
      </div>

      <div class="cook__body">
        <aside
          v-if="recipe.ingredients.length"
          class="cook__ingredients"
          :class="{ 'is-shown': showIngredients }"
          :aria-label="$t('recipe.ingredients')"
        >
          <h3 class="text-title-large font-weight-bold mb-3">{{ $t('recipe.ingredients') }}</h3>
          <IngredientList :ingredients="recipe.ingredients" :progress="progress" />
        </aside>
        <section
          v-touch="swipe"
          class="cook__step"
          :class="{ 'is-hidden': showIngredients }"
          aria-live="polite"
          aria-atomic="true"
        >
          <div :key="shown" class="cook__content" :class="{ 'cook__content--back': backwards }">
            <p class="cook__count">{{ $t('recipe.stepOf', { n: shown, total }) }}</p>
            <p class="cook__text" :class="{ 'cook__text--long': current.text.length > 220 }">{{ current.text }}</p>
          </div>
        </section>
      </div>

      <div class="cook__footer">
        <v-btn
          v-if="total > 1"
          size="x-large"
          variant="tonal"
          color="primary"
          :prepend-icon="mdiChevronLeft"
          :disabled="shown === 1"
          @click="go(shown - 1)"
        >
          {{ $t('recipe.previous') }}
        </v-btn>
        <span v-if="!canKeepAwake" class="cook__hint text-body-small text-medium-emphasis">
          {{ $t('recipe.mayTurnOff') }}
        </span>
        <v-btn
          class="ms-auto"
          size="x-large"
          variant="flat"
          color="primary"
          :append-icon="shown === total ? mdiCheck : mdiChevronRight"
          @click="go(shown + 1)"
        >
          {{ $t(shown === total ? 'recipe.finish' : 'recipe.next') }}
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.cook {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.cook__header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
}
.cook__title {
  flex: 1;
  overflow: hidden;
  font-weight: 700;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cook__progress {
  display: flex;
  gap: 4px;
  padding-inline: 16px;
}
.cook__progress span {
  flex: 1;
  height: 5px;
  border-radius: 999px;
  background: rgba(var(--v-theme-primary), 0.2);
  transition: background 0.3s;
}
.cook__progress .is-past {
  background: rgb(var(--v-theme-primary));
}
.cook__body {
  display: flex;
  flex: 1;
  min-height: 0;
}
.cook__ingredients {
  flex: 0 0 min(380px, 34vw);
  margin: 20px 0 20px 16px;
  padding: 24px;
  overflow-y: auto;
  border-radius: 28px;
  background: rgb(var(--v-theme-surface));
}
.cook__step {
  display: flex;
  flex: 1;
  padding: 24px clamp(20px, 5vw, 88px);
  overflow-y: auto;
}
.cook__content {
  max-width: 24em;
  margin: auto;
  font-size: clamp(1.6rem, 1.1rem + 2.1vw, 2.9rem);
  animation: next 0.3s both;
}
.cook__content--back {
  --from: -24px;
}
.cook__count {
  margin-bottom: 0.9em;
  color: rgb(var(--v-theme-secondary));
  font-size: 1.1rem;
  font-weight: 700;
}
.cook__text {
  line-height: 1.4;
  letter-spacing: -0.005em;
  text-wrap: pretty;
  white-space: pre-line;
}
.cook__text--long {
  font-size: 0.72em;
}
.cook__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px 20px;
}
.cook__hint {
  text-align: center;
}
@keyframes next {
  from {
    opacity: 0;
    transform: translateX(var(--from, 24px));
  }
}
@media (max-width: 959px) {
  .cook__ingredients {
    display: none;
    flex: 1;
    margin: 12px 16px;
    padding: 20px 16px;
  }
  .cook__ingredients.is-shown {
    display: block;
  }
  .cook__step.is-hidden {
    display: none;
  }
  .cook__footer .v-btn {
    flex: 1;
  }
}
</style>
