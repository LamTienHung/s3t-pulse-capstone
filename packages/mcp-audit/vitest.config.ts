import { defineConfig } from 'vitest/config';

// Unit + integration tests for the MCP tools, both transports and the agent's approval gate.
// No Gemini key or network is needed; the WCAG route test launches headless Chromium on a local fixture.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Patches may only be written inside AUDIT_DIR; tests use a throwaway sandbox folder
    env: { AUDIT_DIR: '.tmp-tests', MCP_PROJECT_ROOT: '.' }, // tools see packages/mcp-audit as their root
    // test files create/delete files in .tmp-tests; run them one after another
    fileParallelism: false,
    testTimeout: 30_000, // headless browser start-up on slow CI machines
  },
});