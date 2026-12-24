// ESLint 9 flat config for the HW2 MCP dev-agent project
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // fixtures/ is intentionally broken audit input and must never be "fixed" by lint
  { ignores: ['node_modules', 'dist', 'coverage', 'fixtures', '.tmp-tests'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    files: ['**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },

  // stdio MCP discipline: the server and shared code must never write to stdout
  {
    files: ['src/server/**/*.ts', 'src/shared/**/*.ts'],
    rules: {
      'no-console': 'error', // use shared/log.ts (stderr) instead
    },
  },
);