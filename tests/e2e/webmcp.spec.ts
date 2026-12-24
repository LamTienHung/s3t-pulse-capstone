import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// WebMCP is not enabled in Playwright's Chromium, so a fake document.modelContext records the tools
// the app registers; the test then plays the agent by calling execute() on them.
const API = 'http://localhost:8080/api/v2';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type' };
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const ID = '6660bb00b3c4d5e6f7a8b9c1';
const OPEN = {
  _id: ID,
  ownerUid: 'owner-1',
  ownerName: 'Mai',
  title: 'Gate 3 crowd crush',
  summary: 'Evidence and witness posts collected about gate 3.',
  status: 'open',
  evidencePostIds: [],
  revision: 2,
  createdAt: '2026-12-20T08:00:00.000Z',
  updatedAt: '2026-12-24T08:00:00.000Z',
};

type AgentWindow = Window & {
  __webmcp: { tools: Map<string, { execute: (input: unknown) => Promise<unknown> }> };
  __call?: Promise<unknown>;
};

async function setup(page: Page, { signedIn }: { signedIn: boolean }) {
  const signCalls: (string | undefined)[] = [];
  await page.addInitScript((user) => {
    const tools = new Map();
    const modelContext = {
      tools,
      registerTool(tool: { name: string }, options: { signal?: AbortSignal } = {}) {
        if (tools.has(tool.name)) return Promise.reject(new Error(`duplicate tool ${tool.name}`));
        tools.set(tool.name, tool);
        options.signal?.addEventListener('abort', () => tools.delete(tool.name));
        return Promise.resolve();
      },
    };
    Object.defineProperty(document, 'modelContext', { value: modelContext });
    (window as unknown as { __webmcp: typeof modelContext }).__webmcp = modelContext;
    // A signed-in Firebase session, as the SDK persists it (fake project, nothing is contacted)
    if (user) localStorage.setItem('firebase:authUser:e2e-fake-api-key:[DEFAULT]', JSON.stringify(user));
  }, signedIn
    ? {
        uid: 'agent-test-uid',
        email: 'tester@s3t.test',
        displayName: 'Tester',
        emailVerified: true,
        isAnonymous: false,
        providerData: [],
        stsTokenManager: { refreshToken: 'fake-refresh', accessToken: 'fake-id-token', expirationTime: Date.now() + 3_600_000 },
        createdAt: '1766500000000',
        lastLoginAt: '1766500000000',
        apiKey: 'e2e-fake-api-key',
        appName: '[DEFAULT]',
      }
    : null);

  // Firebase re-checks a restored session once (accounts:lookup)
  await page.route('https://identitytoolkit.googleapis.com/**', (route) =>
    route.fulfill({
      json: { users: [{ localId: 'agent-test-uid', email: 'tester@s3t.test', displayName: 'Tester', emailVerified: true, providerUserInfo: [] }] },
      headers: { 'access-control-allow-origin': '*' },
    }),
  );
  await page.route(`${API}/dossiers**`, (route) => route.fulfill({ json: route.request().url().endsWith('/dossiers') ? [OPEN] : OPEN, headers: CORS }));
  await page.route(`${API}/petitions/**`, (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.method() === 'POST') {
      signCalls.push(request.headers().authorization);
      return route.fulfill({ status: 201, json: { dossierId: ID, signatureCount: 42, signed: true }, headers: CORS });
    }
    if (request.url().endsWith('/me')) return route.fulfill({ json: { dossierId: ID, signed: false }, headers: CORS });
    return route.fulfill({ json: { dossierId: ID, signatureCount: 41 }, headers: CORS });
  });
  await page.route(`${API}/posts**`, (route) => route.fulfill({ json: [], headers: CORS }));
  return signCalls;
}

const callTool = (page: Page, name: string, input: unknown) =>
  page.evaluate(
    ([toolName, toolInput]) => {
      const w = window as unknown as AgentWindow;
      const tool = w.__webmcp.tools.get(toolName as string);
      if (!tool) throw new Error(`tool ${String(toolName)} is not registered`);
      w.__call = tool.execute(toolInput).catch((err: Error) => ({ error: err.message }));
    },
    [name, input] as const,
  );
const callResult = (page: Page) => page.evaluate(() => (window as unknown as AgentWindow).__call);

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
});

test('the app registers its 5 tools with the browser agent', async ({ page }) => {
  await setup(page, { signedIn: false });
  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => [...(window as unknown as AgentWindow).__webmcp.tools.keys()]))
    .toEqual(['list_dossiers', 'get_dossier', 'get_streak_summary', 'open_page', 'sign_petition']);
});

test('read-only tool: get_dossier answers without asking the user', async ({ page }) => {
  await setup(page, { signedIn: false });
  await page.goto('/');
  await callTool(page, 'get_dossier', { dossierId: ID });
  expect(await callResult(page)).toMatchObject({ title: 'Gate 3 crowd crush', signatureCount: 41, canBeSigned: true });
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('open_page navigates the app; a bad page name is refused', async ({ page }) => {
  await setup(page, { signedIn: false });
  await page.goto('/');
  await callTool(page, 'open_page', { page: 'dossier', dossierId: ID });
  await expect(page).toHaveURL(new RegExp(`/dossier/${ID}$`));
  await callTool(page, 'open_page', { page: 'javascript:alert(1)' });
  expect(await callResult(page)).toMatchObject({ error: expect.stringContaining('Invalid input for open_page') });
});

test('sign_petition while signed out is refused without a dialog', async ({ page }) => {
  const signCalls = await setup(page, { signedIn: false });
  await page.goto('/');
  await callTool(page, 'sign_petition', { dossierId: ID });
  expect(await callResult(page)).toMatchObject({ error: expect.stringContaining('not signed in') });
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(signCalls).toHaveLength(0);
});

test('sign_petition: the user is asked first; Deny writes nothing, Allow signs with their own token', async ({ page }) => {
  const signCalls = await setup(page, { signedIn: true });
  await page.goto('/');
  await expect(page.getByText('Hi, Tester')).toBeVisible();

  // 1st call → Deny
  await callTool(page, 'sign_petition', { dossierId: ID });
  const dialog = page.getByRole('dialog', { name: 'Sign this petition?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Gate 3 crowd crush');
  await expect(dialog.getByRole('button', { name: 'Deny' })).toBeFocused(); // a stray Enter never approves
  await dialog.getByRole('button', { name: 'Deny' }).click();
  expect(await callResult(page)).toEqual({ signed: false, reason: 'The user denied this request.' });
  await expect(dialog).toBeHidden();
  expect(signCalls).toHaveLength(0);

  // 2nd call → Esc also means Deny
  await callTool(page, 'sign_petition', { dossierId: ID });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await callResult(page)).toMatchObject({ signed: false });
  expect(signCalls).toHaveLength(0);

  // 3rd call → Allow
  await callTool(page, 'sign_petition', { dossierId: ID });
  await dialog.getByRole('button', { name: 'Allow and sign' }).click();
  expect(await callResult(page)).toEqual({ signed: true, signatureCount: 42 });
  expect(signCalls).toEqual(['Bearer fake-id-token']);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: the consent dialog has no WCAG 2.2 AA violations (${scheme} theme)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await setup(page, { signedIn: true });
    await page.goto('/');
    await expect(page.getByText('Hi, Tester')).toBeVisible();
    await callTool(page, 'sign_petition', { dossierId: ID });
    await expect(page.getByRole('dialog', { name: 'Sign this petition?' })).toBeVisible();
    const result = await new AxeBuilder({ page }).include('dialog').withTags(WCAG_22_AA).analyze();
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
}