import js from '@eslint/js';
import vue from 'eslint-plugin-vue';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

// Formatting is Prettier's job (npm run format); ESLint only looks for mistakes.
export default [
  { ignores: ['dist/', 'outputs/', 'public/', 'node_modules/', '.nuxt/', '.output/', 'work/pi/'] },
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  prettier,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    // Nuxt auto-imports Vue and its own composables (ref, computed, useHead, …) into app/.
    files: ['app/**/*.{js,vue,ts}'],
    rules: { 'no-undef': 'off', 'vue/multi-word-component-names': 'off' },
  },
];
