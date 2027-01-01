<script setup lang="ts">
import { mdiCalendarCheckOutline, mdiCheck, mdiNotePlusOutline, mdiPencilOutline } from '@mdi/js'
import { computed, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { onBeforeRouteLeave } from 'vue-router'
import type { Recipe } from '@/api/types'
import { dayText, isoDay } from '@/lib/day'
import { useReadOnly } from '@/lib/readOnly'
import { useFormErrors } from '@/lib/useFormErrors'
import { useUiStore } from '@/stores/ui'
import { usePersonal } from './personal'
import { ratingText } from './rating'
import StarRating from './StarRating.vue'
import { useRecipesStore } from './store'

/** Lo que cada cuenta tiene apuntado de la receta: su valoración, cuándo la ha cocinado y sus notas. */
const { recipe } = defineProps<{ recipe: Recipe }>()

const { t, locale } = useI18n()
const ui = useUiStore()
const recipes = useRecipesStore()
const { annotate, setCooked } = usePersonal()
const readOnly = useReadOnly()

const personal = computed(() => recipe.personal)
const cookedToday = computed(() => personal.value.last_cooked_on === isoDay())
/** La media solo dice algo si ha opinado alguien más. */
const showAverage = computed(() => recipe.ratings_count > (personal.value.rating === null ? 0 : 1))
const cookedText = computed(() => {
  const { last_cooked_on: last, times_cooked: times } = personal.value
  return [
    last && !cookedToday.value && t('personal.lastCooked', { date: dayText(last, locale.value) }),
    times > 0 && t('personal.timesCooked', times),
  ]
    .filter(Boolean)
    .join(' · ')
})

/** Sin conexión solo se lee: lo que está sin apuntar no se enseña. */
const showRating = computed(() => !readOnly.value || personal.value.rating !== null || showAverage.value)
const showCooked = computed(() => !readOnly.value || personal.value.times_cooked > 0)
const showNotes = computed(() => !readOnly.value || personal.value.notes !== null)

/** El día se mira al pulsar: la ficha puede llevar abierta desde ayer. */
function toggleCooked(): void {
  const day = isoDay()
  void setCooked(recipe, day, personal.value.last_cooked_on !== day)
}

// --- Notas ---

const { saving, errorsOf, submit } = useFormErrors()
const field = useTemplateRef('field')
const editButton = useTemplateRef('editButton')
/** Lo que se está escribiendo; `null` si no se están cambiando. */
const draft = ref<string | null>(null)

async function edit(): Promise<void> {
  draft.value = personal.value.notes ?? ''
  await nextTick()
  field.value?.focus()
}

async function close(): Promise<void> {
  draft.value = null
  // El botón que tenía el foco ya no está
  await nextTick()
  ;(editButton.value?.$el as HTMLElement | undefined)?.focus()
}

async function save(): Promise<void> {
  const notes = draft.value?.trim() || null
  if (notes === personal.value.notes || (await submit(() => recipes.annotate(recipe, { notes })))) await close()
}

onBeforeRouteLeave(() => {
  if (draft.value === null || draft.value.trim() === (personal.value.notes ?? '')) return true
  return ui.confirm({
    title: t('editor.leaveTitle'),
    text: t('editor.leaveText'),
    confirmLabel: t('editor.leaveConfirm'),
    destructive: true,
  })
})
</script>

<template>
  <section
    v-if="showRating || showCooked || showNotes || draft !== null"
    class="personal"
    :aria-label="$t('personal.title')"
  >
    <div v-if="showRating" class="personal__rating no-print">
      <div class="d-flex flex-wrap align-baseline ga-3">
        <span class="text-label-large">{{ $t('personal.rating') }}</span>
        <span v-if="showAverage" class="text-body-small text-medium-emphasis">
          {{
            $t('personal.average', { average: ratingText(recipe.average_rating!, $i18n.locale) }, recipe.ratings_count)
          }}
        </span>
      </div>
      <div class="d-flex flex-wrap align-center ga-2">
        <StarRating
          :model-value="personal.rating"
          :label="$t('personal.rating')"
          :readonly="readOnly"
          @update:model-value="annotate(recipe, { rating: $event })"
        />
        <v-btn
          v-if="personal.rating && !readOnly"
          variant="text"
          color="primary"
          size="small"
          @click="annotate(recipe, { rating: null })"
        >
          {{ $t('personal.clearRating') }}
        </v-btn>
      </div>
    </div>

    <div v-if="showCooked" class="personal__cooked no-print">
      <v-btn
        v-if="!readOnly || cookedToday"
        :readonly="readOnly"
        :variant="cookedToday ? 'flat' : 'tonal'"
        color="primary"
        :prepend-icon="cookedToday ? mdiCheck : mdiCalendarCheckOutline"
        :aria-pressed="cookedToday"
        @click="toggleCooked"
      >
        {{ $t('personal.cookedToday') }}
      </v-btn>
      <span v-if="cookedText" class="text-body-small text-medium-emphasis">{{ cookedText }}</span>
    </div>

    <form v-if="draft !== null" class="personal__notes no-print" @submit.prevent="save">
      <v-textarea
        ref="field"
        v-model="draft"
        variant="outlined"
        rows="3"
        auto-grow
        maxlength="2000"
        :label="$t('personal.notes')"
        :placeholder="$t('personal.notesPlaceholder')"
        :hint="$t('personal.notesHint')"
        persistent-hint
        :error-messages="errorsOf('notes')"
      />
      <div class="d-flex justify-end ga-2 mt-2">
        <v-btn variant="text" color="primary" @click="close">{{ $t('common.cancel') }}</v-btn>
        <v-btn type="submit" variant="flat" color="primary" :loading="saving">{{ $t('editor.save') }}</v-btn>
      </div>
    </form>
    <div v-else-if="personal.notes" class="personal__notes">
      <div class="d-flex align-center ga-1">
        <h2 class="text-label-large">{{ $t('personal.notes') }}</h2>
        <v-btn
          v-if="!readOnly"
          ref="editButton"
          class="no-print"
          icon
          size="36"
          variant="text"
          color="primary"
          :aria-label="$t('personal.editNotes')"
          @click="edit"
        >
          <v-icon :icon="mdiPencilOutline" size="20" />
        </v-btn>
      </div>
      <p class="personal__text">{{ personal.notes }}</p>
    </div>
    <v-btn
      v-else-if="!readOnly"
      ref="editButton"
      class="personal__add no-print"
      variant="text"
      color="primary"
      :prepend-icon="mdiNotePlusOutline"
      @click="edit"
    >
      {{ $t('personal.addNotes') }}
    </v-btn>
  </section>
</template>

<style scoped>
.personal {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 48px;
  align-items: flex-end;
  margin-top: 32px;
  padding: 18px 24px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 28px;
  background: rgb(var(--v-theme-surface));
}
.personal__rating {
  display: grid;
  gap: 2px;
}
.personal__cooked {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
}
/* A la altura de las estrellas */
.personal__cooked,
.personal__add {
  min-height: 42px;
}
.personal__add {
  margin-inline-start: auto;
}
.personal__notes {
  flex: 1 0 100%;
}
.personal__text {
  max-width: 75ch;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
/* Vuetify la atenúa dos veces, y no llega al contraste AA */
.personal__notes :deep(.v-messages) {
  opacity: 1;
}
@media screen and (max-width: 959px) {
  .personal {
    gap: 8px 16px;
    margin-top: 20px;
    padding: 12px 16px;
  }
  .personal__rating {
    flex: 1 0 100%;
  }
  .personal__add {
    margin-inline: auto -8px;
  }
}
/* En papel, solo las notas */
@media print {
  .personal {
    margin-top: 12px;
    padding: 0;
    border: 0;
  }
  .personal:not(:has(.personal__text)) {
    display: none;
  }
}
</style>
