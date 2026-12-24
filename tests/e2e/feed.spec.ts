import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const API = 'http://localhost:8080/api/v2';
const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

// 1x1 PNG served for every Cloudinary URL so images load without the network
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

// Two authors with recent posts (→ 2 stories) and one old post (feed only)
const POSTS = [
  { _id: 'p3', authorUid: 'mod', username: 'Moderator', caption: 'Round 14 handcam', createdAt: minutesAgo(5) },
  { _id: 'p2', authorUid: 'cw', username: 'CommunityWatch', caption: 'Recoil telemetry', createdAt: minutesAgo(30) },
  { _id: 'p1', authorUid: 'mod', username: 'Moderator', caption: 'Dossier opened', createdAt: minutesAgo(90) },
  { _id: 'p0', authorUid: 'cw', username: 'CommunityWatch', caption: 'Archive', createdAt: '2026-01-01T00:00:00.000Z' },
].map((p) => ({ ...p, mediaUrl: `https://res.cloudinary.com/demo/image/upload/${p._id}.png` }));

async function mockBackend(page: Page) {
  await page.route(`${API}/posts**`, (route) =>
    route.fulfill({ json: POSTS, headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.route('https://res.cloudinary.com/**', (route) =>
    route.fulfill({ body: PIXEL, contentType: 'image/png' }),
  );
}

// Fail any test that triggers an uncaught runtime error
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
  await mockBackend(page);
  await page.goto('/feed');
});

test('feed renders api posts with stable cards; signed-out users get the hint', async ({ page }) => {
  const feed = page.getByRole('region', { name: 'Evidence feed' });
  await expect(feed.getByRole('article')).toHaveCount(4);
  await expect(feed.getByRole('article').first()).toContainText('Round 14 handcam');
  await expect(page.getByText('Sign in to submit community evidence.')).toBeVisible();
});

test('stories strip: one bubble per recent author, opens an accessible dialog', async ({ page }) => {
  const strip = page.getByRole('region', { name: 'Incident stories' });
  const bubbles = strip.getByRole('listitem');
  await expect(bubbles).toHaveCount(2);

  // Name starts with the visible username (WCAG 2.5.3) and announces the post count
  const moderator = strip.getByRole('button', { name: /^Moderator story, 2 posts$/ });
  await moderator.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Story by Moderator' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Post 1 of 2')).toBeVisible();
  await expect(dialog.getByText('Dossier opened')).toBeVisible(); // oldest first

  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('Post 2 of 2')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Next' })).toBeDisabled();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('Verify is a toggle button: constant name, state via aria-pressed', async ({ page }) => {
  const verify = page.getByRole('article').first().getByRole('button', { name: /^Verify evidence by/ });
  await expect(verify).toHaveAttribute('aria-pressed', 'false');
  await verify.click();
  await expect(verify).toHaveAttribute('aria-pressed', 'true');
  await expect(verify).toHaveAccessibleName(/^Verify evidence by/);
});

test('api failure is announced instead of crashing', async ({ page }) => {
  await page.unroute(`${API}/posts**`);
  await page.route(`${API}/posts**`, (route) =>
    route.fulfill({ status: 500, json: { error: 'Internal server error' }, headers: { 'access-control-allow-origin': '*' } }),
  );
  await page.reload();
  await expect(page.getByRole('alert')).toHaveText('Internal server error');
});

test('page has no WCAG 2.2 A/AA violations (axe-core), story dialog included', async ({ page }) => {
  await expect(page.getByRole('article').first()).toBeVisible();
  const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

  const feed = await new AxeBuilder({ page }).withTags(tags).analyze();
  const feedSummary = feed.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`);
  expect(feedSummary, feedSummary.join('\n')).toEqual([]);

  await page.getByRole('button', { name: /^CommunityWatch story/ }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const dialog = await new AxeBuilder({ page }).withTags(tags).analyze();
  const dialogSummary = dialog.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`);
  expect(dialogSummary, dialogSummary.join('\n')).toEqual([]);
});
