import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { applyPatch, planPatch } from '../src/shared/patch';

// AUDIT_DIR is .tmp-tests (vitest.config.ts)
const FILE = '.tmp-tests/site/index.html';
const HTML = '<html>\n  <body>\n    <img src="a.svg" />\n    <div onclick="like()">Like</div>\n  </body>\n</html>\n';

beforeEach(async () => {
  await mkdir('.tmp-tests/site', { recursive: true });
  await writeFile(FILE, HTML, 'utf8');
});
afterEach(async () => {
  await rm('.tmp-tests/site', { recursive: true, force: true });
});

describe('planPatch (read-only preview)', () => {
  it('builds a real unified diff without touching the file', async () => {
    const check = await planPatch(FILE, '<img src="a.svg" />', '<img src="a.svg" alt="Round 14 handcam" />');
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(check.plan.diff).toContain(`--- a/${FILE}`);
    expect(check.plan.diff).toContain(`+++ b/${FILE}`);
    expect(check.plan.diff).toMatch(/@@ -\d+,\d+ \+\d+,\d+ @@/);
    expect(check.plan.diff).toContain('-    <img src="a.svg" />');
    expect(check.plan.diff).toContain('+    <img src="a.svg" alt="Round 14 handcam" />');
    expect(await readFile(FILE, 'utf8')).toBe(HTML);
  });

  it('guards: outside AUDIT_DIR, outside root, wrong file type, ambiguous or missing snippet', async () => {
    await mkdir('.tmp-tests/site', { recursive: true });
    await writeFile('.tmp-tests/site/.env', 'X=1\n', 'utf8');
    expect(await planPatch('src/agent/run.ts', 'a', 'b')).toMatchObject({ ok: false, error: expect.stringContaining('outside AUDIT_DIR') });
    expect(await planPatch('../EX0/index.html', 'a', 'b')).toMatchObject({ ok: false, error: expect.stringContaining('outside the project root') });
    expect(await planPatch('.tmp-tests/site/.env', 'X', 'Y')).toMatchObject({ ok: false, error: expect.stringContaining('only .html') });
    expect(await planPatch(FILE, '  ', 'x')).toMatchObject({ ok: false, error: expect.stringContaining('matched') });
    expect(await planPatch(FILE, '<span>', 'x')).toMatchObject({ ok: false, error: expect.stringContaining('matched 0 times') });
  });

  it('matches LF snippets against CRLF files', async () => {
    await writeFile(FILE, HTML.replace(/\n/g, '\r\n'), 'utf8');
    const check = await planPatch(FILE, '<body>\n    <img src="a.svg" />', '<body>\n    <img src="a.svg" alt="x" />');
    expect(check.ok).toBe(true);
  });
});

describe('applyPatch (mutating)', () => {
  it('two concurrent patches on one file both land (no lost update)', async () => {
    const [a, b] = await Promise.all([
      applyPatch(FILE, '<img src="a.svg" />', '<img src="a.svg" alt="Round 14 handcam" />'),
      applyPatch(FILE, '<div onclick="like()">Like</div>', '<button type="button" onclick="like()">Like</button>'),
    ]);
    expect(a.applied && b.applied).toBe(true);
    const text = await readFile(FILE, 'utf8');
    expect(text).toContain('alt="Round 14 handcam"');
    expect(text).toContain('<button type="button" onclick="like()">Like</button>');
  });

  it('a rejected patch leaves the file unchanged', async () => {
    const result = await applyPatch(FILE, 'not in the file', 'x');
    expect(result.applied).toBe(false);
    expect(await readFile(FILE, 'utf8')).toBe(HTML);
  });
});