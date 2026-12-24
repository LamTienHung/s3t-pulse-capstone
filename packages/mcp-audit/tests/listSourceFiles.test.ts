import { mkdir, rm, writeFile } from 'node:fs/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listSourceFiles } from '../src/server/tools/listSourceFiles';

// Runs with MCP_PROJECT_ROOT='.' (vitest.config.ts): the sandbox is packages/mcp-audit/.tmp-tests
const DIR = '.tmp-tests/list';

beforeAll(async () => {
  await mkdir(`${DIR}/features/node_modules/pkg`, { recursive: true });
  await writeFile(`${DIR}/App.tsx`, 'export {}');
  await writeFile(`${DIR}/features/Card.css`, '.card{}');
  await writeFile(`${DIR}/features/notes.txt`, 'not source');
  await writeFile(`${DIR}/features/.env.local.ts`, 'SECRET');
  await writeFile(`${DIR}/features/node_modules/pkg/index.js`, 'x');
});
afterAll(async () => {
  await rm(DIR, { recursive: true, force: true });
});

describe('list_source_files', () => {
  it('lists source files only (no .txt, no node_modules, no .env*) as root-relative paths', async () => {
    const list = await listSourceFiles(DIR);
    expect(list.files.sort()).toEqual([`${DIR}/App.tsx`, `${DIR}/features/Card.css`]);
    expect(list.truncated).toBe(false);
  });

  it('refuses folders outside the project root', async () => {
    await expect(listSourceFiles('../../..')).rejects.toThrow(/outside the project root/);
  });
});