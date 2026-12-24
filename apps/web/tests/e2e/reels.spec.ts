import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const REELS_API = 'http://localhost:8080/api/v2/reels';
const CORS = { 'access-control-allow-origin': '*' };
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
// 1×1 PNG used for every poster
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

const reel = (id: string, username: string, caption: string, createdAt: string) => ({
  _id: id,
  authorUid: `uid-${id}`,
  username,
  caption,
  videoUrl: `https://res.cloudinary.com/demo/video/upload/${id}.mp4`,
  posterUrl: `https://res.cloudinary.com/demo/video/upload/${id}.jpg`,
  durationSec: 14,
  width: 720,
  height: 1280,
  createdAt,
});

const REELS = [
  reel('r3', 'Mai', 'Handcam POV, round 14', '2026-12-24T03:00:00.000Z'),
  reel('r2', 'Khoa', 'Fans outside the stadium', '2026-12-24T02:00:00.000Z'),
  reel('r1', 'Lan', 'Tifo preparation', '2026-12-24T01:00:00.000Z'),
];

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
  await page.route(REELS_API, (route) => route.fulfill({ json: REELS, headers: CORS }));
  // Posters load; the videos themselves are not needed (and are never downloaded: preload="none")
  await page.route('https://res.cloudinary.com/demo/**', (route) =>
    route.request().url().endsWith('.jpg')
      ? route.fulfill({ body: PIXEL, contentType: 'image/png' })
      : route.fulfill({ status: 404, body: '' }),
  );
});

test('reels load newest first, each one labelled by author and caption', async ({ page }) => {
  await page.goto('/reels');
  await expect(page).toHaveTitle('Reels · S3T Pulse');
  const list = page.getByRole('list', { name: 'Reels' });
  const reels = list.getByRole('article');
  await expect(reels).toHaveCount(3);
  await expect(reels.first()).toHaveAccessibleName('Reel by Mai: Handcam POV, round 14');
  await expect(page.getByText('Sign in to share a reel.')).toBeVisible();
});

test('keyboard: Tab reaches the first reel, ↓ / ↑ / End / Home move between reels', async ({ page }) => {
  await page.goto('/reels');
  const reels = page.getByRole('list', { name: 'Reels' }).getByRole('article');
  await expect(reels).toHaveCount(3);

  await reels.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(reels.nth(1)).toBeFocused();
  await page.keyboard.press('End');
  await expect(reels.nth(2)).toBeFocused();
  await page.keyboard.press('ArrowDown'); // already last: stays
  await expect(reels.nth(2)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(reels.first()).toBeFocused();
  await page.keyboard.press('ArrowUp'); // already first: stays
  await expect(reels.first()).toBeFocused();
});

test('Play and Sound are toggles with constant names; video starts muted', async ({ page }) => {
  await page.goto('/reels');
  const first = page.getByRole('list', { name: 'Reels' }).getByRole('article').first();
  const play = first.getByRole('button', { name: 'Play' });
  const sound = first.getByRole('button', { name: 'Sound' });

  await expect(play).toHaveAttribute('aria-pressed', 'true'); // plays while on screen (motion allowed)
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  expect(await first.locator('video').evaluate((v: HTMLVideoElement) => v.muted)).toBe(true);

  await play.click();
  await expect(play).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
  expect(await first.locator('video').evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
});

test('prefers-reduced-motion: no reel starts by itself (WCAG 2.2.2)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/reels');
  const plays = page.getByRole('list', { name: 'Reels' }).getByRole('button', { name: 'Play' });
  await expect(plays).toHaveCount(3);
  for (const button of await plays.all()) await expect(button).toHaveAttribute('aria-pressed', 'false');
});

for (const scheme of ['dark', 'light'] as const) {
  test(`axe: no WCAG 2.2 AA violations on the reels page (${scheme} theme)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/reels');
    await expect(page.getByRole('list', { name: 'Reels' }).getByRole('article')).toHaveCount(3);
    const result = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
    expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

test('reflow at 320 px: no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/reels');
  await expect(page.getByRole('list', { name: 'Reels' }).getByRole('article')).toHaveCount(3);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
});