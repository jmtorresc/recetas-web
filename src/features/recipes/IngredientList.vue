<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { RecipeIngredient } from '@/api/types'
import type { Progress } from './progress'
import { formatQuantity, scaleLine, type ScaledLine } from './scale'

const { ingredients, progress } = defineProps<{ ingredients: RecipeIngredient[]; progress: Progress }>()
const { locale } = useI18n()

interface Group {
  title: string | null
  lines: (ScaledLine & { id: string })[]
}

/** Las líneas seguidas del mismo grupo («Para la masa»), juntas. */
const groups = computed(() =>
  ingredients.reduce<Group[]>((found, line) => {
    if (found.length === 0 || found.at(-1)!.title !== line.section) found.push({ title: line.section, lines: [] })
    found.at(-1)!.lines.push({ id: line.id, ...scaleLine(line, progress.factor.value, locale.value) })
    return found
  }, []),
)
const someUnscaled = computed(() => groups.value.some(({ lines }) => lines.some((line) => line.multiply)))
const times = computed(() => formatQuantity(progress.factor.value, locale.value))

function toggle(id: string): void {
  if (!progress.done.delete(id)) progress.done.add(id)
}
</script>

<template>
  <div class="ingredients">
    <template v-for="(group, index) in groups" :key="index">
      <h3 v-if="group.title" class="ingredients__group text-title-small">{{ group.title }}</h3>
      <ul>
        <li v-for="line in group.lines" :key="line.id" :class="{ 'is-done': progress.done.has(line.id) }">
          <v-checkbox-btn
            :model-value="progress.done.has(line.id)"
            color="primary"
            density="comfortable"
            @update:model-value="toggle(line.id)"
          >
            <template #label>
              <span class="ingredients__text">{{ line.text }}</span>
              <strong v-if="line.multiply" class="ingredients__times">
                <span aria-hidden="true">× {{ times }}</span>
                <span class="d-sr-only">{{ $t('recipe.times', { n: times }) }}</span>
              </strong>
            </template>
          </v-checkbox-btn>
        </li>
      </ul>
    </template>
    <p v-if="someUnscaled" class="text-body-small text-medium-emphasis mt-4">
      {{ $t('recipe.multiplyHint', { n: times }) }}
    </p>
  </div>
</template>

<style scoped>
.ingredients ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.ingredients__group {
  margin: 16px 0 4px;
  color: rgb(var(--v-theme-secondary));
  font-weight: 700;
}
.ingredients > :first-child {
  margin-top: 0;
}
.ingredients li + li {
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}
.ingredients :deep(.v-selection-control) {
  align-items: flex-start;
  margin-inline-start: -9px;
}
.ingredients :deep(.v-label) {
  flex: 1;
  gap: 10px;
  justify-content: space-between;
  align-items: baseline;
  padding-block: 9px;
  color: inherit;
  font-size: 1rem;
  line-height: 1.4;
  letter-spacing: normal;
  white-space: normal;
  opacity: 1;
}
.ingredients__text {
  overflow-wrap: anywhere;
}
.ingredients__times {
  flex: none;
  color: rgb(var(--v-theme-secondary));
}
.is-done .ingredients__text {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
  text-decoration: line-through;
}
@media print {
  .ingredients :deep(.v-selection-control__wrapper) {
    display: none;
  }
  .ingredients :deep(.v-label) {
    padding-block: 3px;
    font-size: 11pt;
  }
  .ingredients li {
    break-inside: avoid;
  }
  .is-done .ingredients__text {
    color: inherit;
    text-decoration: none;
  }
}
</style>
