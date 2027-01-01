<script setup lang="ts">
import { mdiChevronLeft, mdiHeartOutline, mdiHomeOutline, mdiPlus, mdiSilverwareForkKnife } from '@mdi/js'
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useDisplay } from 'vuetify'
import { categoryStyle } from '@/features/recipes/categories'
import { fromRoute, toRoute } from '@/features/recipes/filters'
import { useReadOnly } from '@/lib/readOnly'
import { useCatalogStore } from '@/stores/catalog'
import { usePreferencesStore } from '@/stores/preferences'

const props = defineProps<{ mobile: boolean }>()
const open = defineModel<boolean>({ required: true })

const route = useRoute()
const catalog = useCatalogStore()
const preferences = usePreferencesStore()
const { lgAndUp } = useDisplay()
const readOnly = useReadOnly()

/** Se recuerda lo elegido; si no, minimizado en las pantallas medianas. */
const collapsed = computed(() => !props.mobile && (preferences.menuCollapsed ?? !lgAndUp.value))
const current = computed(() => (route.name === 'recipes' ? fromRoute(route.query) : null))

/** Las etiquetas que lleva alguna receta. Con el menú minimizado no caben. */
const tags = computed(() =>
  collapsed.value ? [] : (catalog.tags.data?.filter((tag) => tag.recipes_count !== 0) ?? []),
)

const items = computed(() => [
  { key: 'home', icon: mdiHomeOutline, to: { name: 'home' as const }, active: route.name === 'home' },
  {
    key: 'allRecipes',
    icon: mdiSilverwareForkKnife,
    to: { name: 'recipes' as const },
    active: current.value !== null && !current.value.category && !current.value.tag && !current.value.favorite,
  },
  {
    key: 'favorites',
    icon: mdiHeartOutline,
    to: { name: 'recipes' as const, query: toRoute({ favorite: true }) },
    active: current.value?.favorite,
  },
])
</script>

<template>
  <v-navigation-drawer
    :model-value="!mobile || open"
    :permanent="!mobile"
    :temporary="mobile"
    :rail="collapsed"
    rail-width="76"
    width="272"
    border="0"
    color="background"
    class="sidebar"
    :aria-label="$t(mobile ? 'nav.categories' : 'nav.main')"
    @update:model-value="open = $event"
  >
    <!-- En el móvil es el botón flotante del recetario -->
    <div v-if="!mobile && !readOnly" class="sidebar__add">
      <v-btn
        :to="{ name: 'recipe-new' }"
        :active="false"
        color="primary"
        variant="flat"
        height="48"
        :icon="collapsed"
        :block="!collapsed"
        :aria-label="$t('recipes.add')"
      >
        <v-icon :icon="mdiPlus" :start="!collapsed" />
        <template v-if="!collapsed">{{ $t('recipes.add') }}</template>
        <v-tooltip activator="parent" :disabled="!collapsed" :text="$t('recipes.add')" aria-hidden="true" />
      </v-btn>
    </div>
    <!--
      Son enlaces de una navegación: se recorren con el tabulador, uno a uno. Todos van a la misma pantalla
      y solo cambia la consulta, que el router no mira para decir cuál es el actual (`aria-current`).
    -->
    <v-list nav role="group" tabindex="-1" class="px-3 pt-4" bg-color="transparent" color="primary">
      <v-list-item
        v-for="item in items"
        :key="item.key"
        :to="item.to"
        :active="item.active"
        :aria-current="item.active ? 'page' : 'false'"
        :prepend-icon="item.icon"
        :title="$t(`nav.${item.key}`)"
        rounded="pill"
        tabindex="0"
      >
        <v-tooltip activator="parent" :disabled="!collapsed" :text="$t(`nav.${item.key}`)" aria-hidden="true" />
      </v-list-item>

      <template v-if="catalog.categories.data?.length">
        <v-divider v-if="collapsed" class="my-3" />
        <v-list-subheader v-else class="mt-2">{{ $t('nav.categories') }}</v-list-subheader>
        <v-list-item
          v-for="category in catalog.categories.data"
          :key="category.id"
          :to="{ name: 'recipes', query: toRoute({ category: category.slug }) }"
          :active="current?.category === category.slug"
          :aria-current="current?.category === category.slug ? 'page' : 'false'"
          :prepend-icon="categoryStyle(category.icon).icon"
          :title="category.name"
          rounded="pill"
          tabindex="0"
        >
          <template v-if="category.recipes_count !== undefined && !collapsed" #append>
            <span class="text-body-small text-medium-emphasis">{{ category.recipes_count }}</span>
          </template>
          <v-tooltip activator="parent" :disabled="!collapsed" :text="category.name" aria-hidden="true" />
        </v-list-item>
      </template>
      <template v-else-if="catalog.categories.loading">
        <v-skeleton-loader v-for="n in 6" :key="n" type="list-item" color="transparent" />
      </template>

      <template v-if="tags.length">
        <v-list-subheader class="mt-2">{{ $t('nav.tags') }}</v-list-subheader>
        <div class="sidebar__tags">
          <v-chip
            v-for="tag in tags"
            :key="tag.id"
            :to="{ name: 'recipes', query: toRoute({ tag: tag.slug }) }"
            :aria-current="current?.tag === tag.slug ? 'page' : 'false'"
            :variant="current?.tag === tag.slug ? 'flat' : 'tonal'"
            color="primary"
            size="small"
            :text="tag.name"
          />
        </div>
      </template>
    </v-list>

    <template v-if="!mobile" #append>
      <v-btn
        class="sidebar__toggle"
        :class="{ 'sidebar__toggle--collapsed': collapsed, 'sidebar__toggle--lower': !readOnly }"
        :icon="mdiChevronLeft"
        size="28"
        color="primary"
        variant="flat"
        :aria-label="$t(collapsed ? 'nav.expand' : 'nav.collapse')"
        :aria-expanded="!collapsed"
        @click="preferences.chooseMenuCollapsed(!collapsed)"
      />
    </template>
  </v-navigation-drawer>
</template>

<style scoped>
/* El botón redondo del boceto, a caballo del borde del menú y a la altura del rótulo de las categorías */
.sidebar__toggle {
  position: absolute;
  top: 182px;
  inset-inline-end: -14px;
  z-index: 1;
}
.sidebar__toggle--lower {
  top: 246px;
}
.sidebar__add {
  padding: 16px 14px 0;
}
.sidebar__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 4px 8px 16px;
}
.sidebar__toggle :deep(.v-icon) {
  transition: transform 0.2s;
}
.sidebar__toggle--collapsed :deep(.v-icon) {
  transform: rotate(180deg);
}
</style>
