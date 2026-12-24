// ESLint 9 flat config for the React 19 + TypeScript frontend
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  // Generated / third-party output is never linted
  { ignores: ['dist', 'node_modules', 'dist-lighthouse', '.lighthouseci'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      // Hooks rules: catches the legacy "useEffect([user, username])" class of bugs
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',

      // Project rules from AGENTS.md
      'no-console': ['error', { allow: ['warn', 'error'] }], // no console.log in UI code
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },

  // Node scripts (Lighthouse gate): no browser globals, console output is their purpose
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
);
