import { defineConfig } from 'vitest/config';

// Unit tests only; Playwright E2E specs live in <repo root>/tests/e2e
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node', // schema tests need no DOM; Node 20+ provides a global File class
    reporters: 'default',
  },
});