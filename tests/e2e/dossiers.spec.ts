import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const API = 'http://localhost:8080/api/v2';
const CORS = { 'access-control-allow-origin': '*' };
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

const POST_ID = '665f1c2ab3c4d5e6f7a8b9c0';
const dossier = (id: string, title: string, status: 'draft' | 'open' | 'closed') => ({
  _id: id,
  ownerUid: 'owner-1',
  ownerName: 'Mai',
  title,
  summary: `Evidence and witness posts collected about: ${title}.`,
  status,
  evidencePostIds: [POST_ID],
  revision: 2,
  createdAt: '2026-12-20T08:00:00.000Z',
  updatedAt: '2026-12-24T08:00:00.000Z',
});

const OPEN = dossier('6660bb00b3c4d5e6f7a8b9c1', 'Gate 3 crowd crush', 'open');
const DRAFT = dossier('6660bb00b3c4d5e6f7a8b9c2', 'Ticket resale ring', 'draft');
const POST = {
  _id: POST_ID,
  authorUid: 'uid-khoa',
  username: 'Khoa',
  caption: 'Gate 3 at 19:40',
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/gate3.png',
  createdAt: '2026-12-23T12:40:00.000Z',
};

async function mockApi(page: Page) {
  const listCalls: string[] = [];
  await page.route(`${API}/dossiers**`, (route) => {
    const url = new URL(route.request().url());
    const id = url.pathname.split('/').pop();
    if (id === 'dossiers') {
      listCalls.push(url.search);
      const status = url.searchParams.get('status');
      const all = [OPEN, DRAFT];
      return route.fulfill({ json: status ? all.filter((d) => d.status === status) : all, headers: CORS });
    }
    const found = [OPEN, DRAFT].find((d) => d._id === id);
    return found
      ? route.fulfill({ json: found, headers: CORS })
      : route.fulfill({ status: 404, json: { error: 'Dossier not found' }, headers: CORS });
  });
  await page.route(`${API}/petitions/**`, (route) => {
    const dossierId = new URL(route.request().url()).pathname.split('/')[4] ?? '';
    return route.fulfill({ json: { dossierId, signatureCount: dossierId === OPEN._id ? 41 : 0 }, headers: CORS });
  });
  await page.route(`${API}/posts**`, (route) => route.fulfill({ json: [POST], headers: CORS }));
  await page.route('https://res.cloudinary.com/demo/**', (route) => route.fulfill({ body: PIXEL, contentType: 'image/png' }));
  return listCalls;
}

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
});

test('list: every dossier shows a written status; signed-out users are asked to sign in', async ({ page }) => {
  await mockApi(page);
  await page.goto('/dossiers');
  await expect(page).toHaveTitle('Evidence dossiers · S3T Pulse');
  const cards = page.getByRole('list', { name: 'Dossiers' }).getByRole('article');
  await expect(cards).toHaveCount(2);
  await expect(cards.first()).toContainText('open');
  await expect(cards.nth(1)).toContainText('draft');
  await expect(page.getByText('Sign in to open a dossier.')).toBeVisible();
  await expect(page.getByRole('form')).toHaveCount(0);
});

test('filter: choosing a status asks the api for that status only', async ({ page }) => {
  const calls = await mockApi(page);
  await page.goto('/dossiers');
  await page.getByLabel('Show').selectOption('open');
  const cards = page.getByRole('list', { name: 'Dossiers' }).getByRole('article');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Gate 3 crowd crush');
  expect(calls).toContain('?status=open');
});

test('detail: shows summary and the linked evidence; visitors get no edit form', async ({ page }) => {
  await mockApi(page);
  await page.goto('/dossiers');
  await page.getByRole('link', { name: 'Gate 3 crowd crush' }).click();
  await expect(page).toHaveURL(/\/dossier\/6660bb00b3c4d5e6f7a8b9c1$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gate 3 crowd crush');
  await expect(page.getByRole('heading', { name: 'Evidence (1)' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Gate 3 at 19:40' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Delete draft' })).toHaveCount(0);
});

test('petition: an open dossier shows its live counter; signed-out users are asked to sign in', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/dossier/${OPEN._id}`);
  const petition = page.getByRole('region', { name: 'Petition' });
  await expect(petition.getByRole('status')).toHaveText('41 signatures');
  await expect(petition.getByText('Sign in to add your signature.')).toBeVisible();
  await expect(petition.getByRole('button', { name: 'Sign this petition' })).toHaveCount(0);
});

test('petition: a draft dossier cannot be signed yet', async ({ page }) => {
  await mockApi(page);
  await page.goto(`/dossier/${DRAFT._id}`);
  const petition = page.getByRole('region', { name: 'Petition' });
  await expect(petition.getByRole('status')).toHaveText('0 signatures');
  await expect(petition.getByText('Signatures open once the owner publishes this dossier.')).toBeVisible();
});

test('detail: an unknown id shows a friendly "not found" with a way back', async ({ page }) => {
  await mockApi(page);
  await page.goto('/dossier/6660bb00b3c4d5e6f7a8b9ff');
  await expect(page.getByRole('heading', { name: 'Dossier not found' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to all dossiers' }).click();
  await expect(page).toHaveURL(/\/dossiers$/);
});

test('nav: the drawer links to the dossiers page', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Dossiers' }).first().click();
  await expect(page).toHaveURL(/\/dossiers$/);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`axe: no WCAG 2.2 AA violations on dossier list and detail (${scheme} theme)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await mockApi(page);
    for (const path of ['/dossiers', `/dossier/${OPEN._id}`]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/Loading/);
      await expect(page.locator('main [role="status"]', { hasText: 'Loading' })).toHaveCount(0);
      const result = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
      expect(result.violations, `${path}: ${JSON.stringify(result.violations.map((v) => v.id))}`).toEqual([]);
    }
  });
}