import AxeBuilder from '@axe-core/playwright';
import type { McpServer } from '@modelcontextprotocol/server';
import { chromium, type Page } from 'playwright';
import * as z from 'zod/v4';
import { log } from '../../shared/log';

// WCAG 2.2 A/AA rule tags run by axe-core
export const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_SNAPSHOT_CHARS = 4000;
const NAV_TIMEOUT_MS = 15_000;
const SETTLE_TIMEOUT_MS = 5_000;

// ---- Output contract ----
const ViolationSchema = z.object({
  rule: z.string(), // axe rule id, or "clickable-non-interactive" (custom)
  impact: z.string(),
  wcag: z.array(z.string()), // success-criterion tags, e.g. ["wcag2a", "wcag111"]
  help: z.string(),
  target: z.string(), // CSS selector of the failing node
  html: z.string(), // outer HTML snippet (truncated)
});

export const WcagRouteReportSchema = z.object({
  url: z.string(),
  title: z.string(),
  clean: z.boolean(),
  violationCount: z.number().int(),
  violations: z.array(ViolationSchema),
  ariaSnapshot: z.string(), // Playwright accessibility tree (YAML), truncated
});

type Violation = z.infer<typeof ViolationSchema>;
export type WcagRouteReport = z.infer<typeof WcagRouteReportSchema>;

const clip = (s: string, n = 200) => (s.length > n ? `${s.slice(0, n)}…` : s);

// SSRF guard: the agent may only open local development routes
export function assertLocalRoute(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('Refused: only http(s) routes');
  if (!LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(`Refused: "${url.hostname}" is not a local route (allowed: localhost, 127.0.0.1)`);
  }
  return url;
}

// axe does not flag click handlers on non-interactive elements (keyboard users cannot reach them),
// so this custom rule covers WCAG 2.1.1 Keyboard / 4.1.2 Name, Role, Value for onclick attributes.
async function findClickableNonInteractive(page: Page): Promise<Violation[]> {
  const nodes = await page.$$eval('[onclick]', (elements) =>
    elements
      .filter((el) => {
        const interactive = ['BUTTON', 'A', 'INPUT', 'SELECT', 'TEXTAREA', 'SUMMARY'].includes(el.tagName);
        return !interactive && !(el.hasAttribute('role') && el.hasAttribute('tabindex'));
      })
      .map((el) => ({ tag: el.tagName.toLowerCase(), html: el.outerHTML, cls: el.getAttribute('class') ?? '' })),
  );
  return nodes.map((n) => ({
    rule: 'clickable-non-interactive',
    impact: 'serious',
    wcag: ['wcag2a', 'wcag211', 'wcag412'],
    help: `<${n.tag} onclick> is not keyboard accessible; use <button type="button">`,
    target: n.cls ? `${n.tag}.${n.cls.split(/\s+/).join('.')}` : n.tag,
    html: clip(n.html),
  }));
}

// Pure audit logic (exported for tests). BROWSER_EXECUTABLE lets you reuse an installed Chrome.
export async function auditWcagRoute(rawUrl: string): Promise<WcagRouteReport> {
  const url = assertLocalRoute(rawUrl);
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.BROWSER_EXECUTABLE || undefined,
  });

  try {
    // axe-core needs an explicit context: browser.newPage() makes AxeBuilder throw "Please use browser.newContext()"
    const context = await browser.newContext();
    const page = await context.newPage();
    const response = await page.goto(url.href, { waitUntil: 'load', timeout: NAV_TIMEOUT_MS });
    if (!response?.ok()) throw new Error(`Route answered HTTP ${response?.status() ?? 'no response'}`);
    // Single-page apps render after "load" and then fetch data: give them a moment to settle
    // (best effort: a page with a live socket or polling may never become fully idle)
    await page.waitForLoadState('networkidle', { timeout: SETTLE_TIMEOUT_MS }).catch(() => undefined);

    const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    const violations: Violation[] = axe.violations.flatMap((v) =>
      v.nodes.map((node) => ({
        rule: v.id,
        impact: v.impact ?? 'unknown',
        wcag: v.tags.filter((t) => t.startsWith('wcag')),
        help: v.help,
        target: node.target.map(String).join(' '),
        html: clip(node.html),
      })),
    );
    violations.push(...(await findClickableNonInteractive(page)));

    // Accessibility tree as Playwright sees it (page.accessibility.snapshot() no longer exists)
    const tree = await page.locator('body').ariaSnapshot();

    return {
      url: url.href,
      title: await page.title(),
      clean: violations.length === 0,
      violationCount: violations.length,
      violations,
      ariaSnapshot: clip(tree, MAX_SNAPSHOT_CHARS),
    };
  } finally {
    await browser.close(); // never leak a headless browser
  }
}

// ---- MCP registration ----
export function registerAuditWcagRoute(server: McpServer): void {
  server.registerTool(
    'audit_wcag_route',
    {
      title: 'Audit WCAG 2.2 route',
      description:
        'Read-only: opens a LOCAL route (localhost / 127.0.0.1) in headless Chromium, runs axe-core with WCAG 2.2 A/AA ' +
        'rules plus a keyboard check for clickable non-interactive elements, and returns the violations with CSS ' +
        'selectors and HTML snippets, plus the Playwright accessibility tree.',
      inputSchema: z.object({
        url: z.url().describe('Local route to audit, e.g. http://127.0.0.1:4321/'),
      }),
      outputSchema: WcagRouteReportSchema,
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ url }) => {
      log.info(`audit_wcag_route: ${url}`);
      try {
        const report = await auditWcagRoute(url);
        const summary = report.clean
          ? `Clean: no WCAG 2.2 AA violations on ${url}.`
          : `Found ${report.violationCount} WCAG 2.2 AA violation(s) on ${url}.`;
        return {
          isError: !report.clean,
          content: [{ type: 'text' as const, text: `${summary}\n${JSON.stringify(report, null, 2)}` }],
          structuredContent: report,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        log.error('audit_wcag_route failed', { message });
        return { isError: true, content: [{ type: 'text' as const, text: `Audit failed: ${message}` }] };
      }
    },
  );
}