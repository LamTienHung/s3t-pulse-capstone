import { cp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startFixtureServer } from '../src/fixture/serve';
import { applyPatch } from '../src/shared/patch';
import { assertLocalRoute, auditWcagRoute } from '../src/server/tools/auditWcagRoute';

// Real headless Chromium against a copy of the broken fixture (CI installs the browser first)
const SITE = '.tmp-tests/heal';
const PAGE = `${SITE}/index.html`;
let server: Server;
let url: string;

beforeAll(async () => {
  await rm(SITE, { recursive: true, force: true });
  await cp('fixtures/site', SITE, { recursive: true });
  server = await startFixtureServer(SITE, 0);
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(SITE, { recursive: true, force: true });
});

// The minimal fixes the agent is instructed to propose, one per planted violation
const FIXES: [rule: string, find: string, replace: string][] = [
  ['html-has-lang', '<html>', '<html lang="en">'],
  ['color-contrast', '.meta { color: #c4c9cf;', '.meta { color: #57606a;'],
  [
    'label',
    '<input type="text" name="caption" />',
    '<label for="caption">Caption</label>\n        <input type="text" id="caption" name="caption" />',
  ],
  ['image-alt', '<img src="evidence.svg" />', '<img src="evidence.svg" alt="Round 14 handcam screenshot" />'],
  [
    'clickable-non-interactive',
    `<div class="option" onclick="alert('liked')">Like</div>`,
    `<button type="button" class="option" onclick="alert('liked')">Like</button>`,
  ],
  [
    'button-name',
    `<button type="button" onclick="alert('shared')">`,
    `<button type="button" aria-label="Share evidence" onclick="alert('shared')">`,
  ],
  ['link-name', '<a href="#report">', '<a href="#report" aria-label="Report this post">'],
];

describe('audit_wcag_route (headless Chromium + axe-core)', () => {
  it('finds all 7 planted WCAG 2.2 AA violations with selectors and the accessibility tree', async () => {
    const report = await auditWcagRoute(url);
    expect(report.title).toBe('Man Dan FC – Matchday evidence');
    expect(report.violations.map((v) => v.rule).sort()).toEqual(FIXES.map(([rule]) => rule).sort());
    expect(report.violations.find((v) => v.rule === 'image-alt')).toMatchObject({ impact: 'critical', target: 'img' });
    expect(report.ariaSnapshot).toContain('heading "Matchday evidence" [level=1]');
  });

  it('self-healing: after the 7 approved patches the same route is clean', async () => {
    for (const [rule, find, replace] of FIXES) {
      const result = await applyPatch(PAGE, find, replace);
      expect(result.applied, rule).toBe(true);
    }
    const report = await auditWcagRoute(url);
    expect(report.violations).toEqual([]);
    expect(report.clean).toBe(true);
    expect(report.ariaSnapshot).toContain('button "Share evidence"');
  });

  it('refuses non-local routes (no SSRF through the agent)', async () => {
    expect(() => assertLocalRoute('https://example.com/')).toThrow('not a local route');
    expect(() => assertLocalRoute('http://169.254.169.254/latest/meta-data')).toThrow('not a local route');
    expect(() => assertLocalRoute('file:///etc/passwd')).toThrow('only http(s)');
    expect(assertLocalRoute('http://localhost:5173/').hostname).toBe('localhost');
  });

  it('a missing route is a recoverable error, not a crash', async () => {
    await expect(auditWcagRoute(`${url}missing.html`)).rejects.toThrow('HTTP 404');
  });
});