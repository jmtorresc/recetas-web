<script setup lang="ts">
import { mdiLockOutline } from '@mdi/js'
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { createResource, load, type Resource } from '@/api/resource'
import type { Recipe } from '@/api/types'
import ErrorState from '@/components/ErrorState.vue'
import { useAuthStore } from '@/features/auth/store'
import NotFoundView from '@/features/errors/NotFoundView.vue'
import { useRecipesStore } from '../store'
import RecipeEditor from './RecipeEditor.vue'

/**
 * Trae la receta que se va a cambiar o a duplicar antes de abrir el editor. Una nueva solo espera a saber de
 * quién es la sesión: el borrador que hubiera en este navegador puede ser de otra cuenta.
 */
const route = useRoute()
const router = useRouter()
const recipes = useRecipesStore()
const auth = useAuthStore()

const editing = route.name === 'recipe-edit'
const from = String((editing ? route.params.id : route.query.desde) ?? '')
const known = /^[0-9a-f-]{36}$/i.test(from)

const resource: Resource<Recipe> = createResource<Recipe>()
const recipe = computed(() => resource.data)
const missing = computed(() => resource.error?.status === 404)
const request = () => load(resource, () => recipes.fetchRecipe(from))
if (known) void request()
</script>

<template>
  <NotFoundView v-if="missing" />
  <ErrorState v-else-if="resource.error && !recipe" page :error="resource.error" @retry="request" />
  <div v-else-if="(known && !recipe) || !auth.account" class="pa-8" role="status">
    <span class="d-sr-only">{{ $t('common.loading') }}</span>
    <v-skeleton-loader type="heading, article, article" color="transparent" />
  </div>
  <v-empty-state
    v-else-if="editing && !recipe?.can_edit"
    :icon="mdiLockOutline"
    :title="$t('editor.notYoursTitle')"
    :text="$t('editor.notYours')"
    :action-text="$t('recipe.duplicate')"
    @click:action="router.replace({ name: 'recipe-new', query: { desde: from } })"
  />
  <RecipeEditor v-else :recipe="recipe" :copy="!editing" />
</template>
