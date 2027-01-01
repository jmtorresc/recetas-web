import skipFormatting from '@vue/eslint-config-prettier/skip-formatting'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'
import pluginVue from 'eslint-plugin-vue'

export default defineConfigWithVueTs(
  { name: 'recetas/files', files: ['**/*.{ts,mts,vue}'] },
  {
    name: 'recetas/ignores',
    ignores: ['dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**', 'src/api/schema.d.ts'],
  },
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommendedTypeChecked,
  // El formato es cosa de Prettier
  skipFormatting,
  {
    rules: {
      // Los textos de las recetas los escriben personas: nunca como HTML
      'vue/no-v-html': 'error',
      'vue/multi-word-component-names': 'off',
      // Vuetify usa slots con modificador (#item.nombre)
      'vue/valid-v-slot': ['error', { allowModifiers: true }],
    },
  },
)
