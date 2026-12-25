import js from '@eslint/js';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default [
  { ignores: ['**/dist', '**/node_modules', 'playwright-report', 'test-results'] },
  js.configs.recommended,
  { languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: globals.node } },
  {
    files: ['client/src/**/*.{js,jsx}'],
    ...react.configs.flat.recommended,
    languageOptions: { ...react.configs.flat.recommended.languageOptions, globals: globals.browser },
    settings: { react: { version: '19' } },
  },
  react.configs.flat['jsx-runtime'],
  {
    files: ['client/src/**/*.{js,jsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react/prop-types': 'off',
      'react/no-unescaped-entities': 'off',
    },
  },
  { files: ['client/public/sw.js'], languageOptions: { globals: globals.serviceworker } },
  { files: ['e2e/**'], languageOptions: { globals: globals.browser } },
];
