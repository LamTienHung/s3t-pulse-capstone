import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

// The same season the api serves (apps/api/data/season-2026.json), mocked at the network level
const SEASON = JSON.parse(readFileSync(new URL('../../apps/api/data/season-2026.json', import.meta.url), 'utf8')) as {
  updatedAt: string;
  matches: Array<Record<string, unknown> & { id: string }>;
};
const SEASON_API = 'http://localhost:8080/api/v2/streak/seasons/s3t-league-2026';
const CORS = { 'access-control-allow-origin': '*' };
const WCAG_22_AA = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

const streak = (page: Page) => page.getByTestId('streak-number');
const announcer = (page: Page) => page.getByTestId('announcer');
const serve = (route: Route, json: unknown) => route.fulfill({ json, headers: CORS });

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
  await page.route(SEASON_API, (route) => serve(route, SEASON));
});

test('live round: 5 straight defeats, 2nd from bottom, 3 points from safety', async ({ page }) => {
  await page.goto('/streak');
  await expect(page.getByRole('heading', { level: 1, name: 'Man Dan FC Crisis Tracker' })).toBeVisible();
  await expect(page).toHaveTitle('Man Dan FC tracker · S3T Pulse');
  await expect(streak(page)).toHaveText('5');
  await expect(page.getByTestId('focus-summary')).toHaveText('Man Dan FC are 7th of 8 (2nd from bottom), 3 points from safety.');

  const table = page.getByRole('table', { name: /Standings after round 13/ });
  await expect(table.getByRole('row')).toHaveCount(9); // header + 8 clubs
  const row = page.getByTestId('row-man-dan');
  await expect(row.getByRole('rowheader')).toHaveText(/Man Dan FC.*Drop zone/);
  await expect(row).toContainText('down 1 place');
});

test('replay: stepping back re-computes the streak and announces each round', async ({ page }) => {
  await page.goto('/streak');
  await page.getByRole('button', { name: 'Previous round' }).click();
  await expect(streak(page)).toHaveText('4');
  await expect(announcer(page)).toHaveText(/^Round 12: Man Dan FC lost 0–2 away to Saigon River FC\. Losing streak 4\./);

  // Round 11 was postponed: no result, and the run is not broken
  await page.getByRole('button', { name: 'Previous round' }).click();
  await expect(announcer(page)).toHaveText(/^Round 11: Man Dan FC did not play \(match postponed\)\. Losing streak 3\./);

  // The slider jumps straight to round 7, a 2–0 win: streak back to 0
  await page.getByRole('slider', { name: 'Round' }).fill('7');
  await expect(streak(page)).toHaveText('0');
  await expect(page.getByRole('table', { name: /Standings after round 7/ })).toBeVisible();

  await page.getByRole('button', { name: 'Latest round' }).click();
  await expect(streak(page)).toHaveText('5');
});

test('auto-play: never starts by itself, advances one round per tick and can be paused', async ({ page }) => {
  await page.clock.install();
  await page.goto('/streak');
  const autoPlay = page.getByRole('button', { name: 'Auto-play' });
  await expect(autoPlay).toHaveAttribute('aria-pressed', 'false');

  await autoPlay.click(); // from the live round, replay restarts at round 1
  await expect(autoPlay).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('slider', { name: 'Round' })).toHaveValue('1');

  await page.clock.runFor(1500);
  await expect(page.getByRole('slider', { name: 'Round' })).toHaveValue('2');

  await autoPlay.click(); // same name, state via aria-pressed (WCAG 2.5.3 / 4.1.2)
  await expect(autoPlay).toHaveAttribute('aria-pressed', 'false');
  await page.clock.runFor(4500);
  await expect(page.getByRole('slider', { name: 'Round' })).toHaveValue('2');
});

test('fan reactions open in a modal dialog: keyboard, arrow keys and Esc', async ({ page }) => {
  await page.goto('/streak');
  const story = page.getByRole('button', { name: /^Round 13 · lost 1–2 at home to Linh Trung United \(3 reactions\)$/ });
  await story.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: /Fan reactions: Round 13/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Reaction 1 of 3')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText('Reaction 2 of 3')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

for (const scheme of ['dark', 'light'] as const) {
  test(`axe: no WCAG 2.2 AA violations on the tracker or inside the dialog (${scheme} theme)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/streak');
    await expect(streak(page)).toHaveText('5');
    const tracker = await new AxeBuilder({ page }).withTags(WCAG_22_AA).analyze();
    expect(tracker.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);

    await page.getByRole('button', { name: /^Round 13 ·/ }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const dialog = await new AxeBuilder({ page }).include('dialog').withTags(WCAG_22_AA).analyze();
    expect(dialog.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

test('a failed load shows an alert, and "Try again" recovers', async ({ page }) => {
  // A flag, not a request counter: StrictMode mounts effects twice in dev, so the first request is aborted
  let down = true;
  await page.route(SEASON_API, (route) =>
    down ? route.fulfill({ status: 503, json: { error: 'down' }, headers: CORS }) : serve(route, SEASON),
  );
  await page.goto('/streak');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('HTTP 503');
  down = false;
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(streak(page)).toHaveText('5');
});

test('live updates: a new result appears within a minute, without a reload', async ({ page }) => {
  // Round 14 played: Man Dan lose 0–3 at Thu Duc → the streak becomes 6
  const updated = {
    ...SEASON,
    updatedAt: '2026-12-26T21:50:00+07:00',
    matches: SEASON.matches.map((m) =>
      m.id === 'r14-thu-duc-man-dan' ? { ...m, status: 'played', homeGoals: 3, awayGoals: 0 } : m,
    ),
  };
  let published = false; // the new result is seeded into the api while the fan is watching
  await page.route(SEASON_API, (route) => serve(route, published ? updated : SEASON));

  await page.clock.install();
  await page.goto('/streak');
  await expect(streak(page)).toHaveText('5');

  published = true;
  await page.clock.runFor(60_000); // one poll
  await expect(streak(page)).toHaveText('6');
  await expect(announcer(page)).toHaveText(/^Round 14: Man Dan FC lost 0–3 away to Thu Duc Rovers\. Losing streak 6\..*New results loaded\.$/);
});

test('reflow: no sideways scrolling at 320 CSS px (WCAG 1.4.10), the table scrolls inside its own region', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/streak');
  await expect(streak(page)).toHaveText('5');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
  await expect(page.getByRole('region', { name: 'Standings table' })).toHaveAttribute('tabindex', '0');
});