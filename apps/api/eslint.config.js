// ESLint 9 flat config for the Express 5 + TypeScript API
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['node_modules', 'dist', 'coverage'] },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    files: ['**/*.ts'],
    rules: {
      // Project rules from AGENTS.md
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      // Express error handlers need the 4-arg signature; allow "_"-prefixed unused params
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      // Server logs are allowed (stdout is not a protocol channel here, unlike the EX2 MCP server)
      'no-console': 'off',
    },
  },
);