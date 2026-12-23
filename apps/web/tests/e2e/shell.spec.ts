import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

// Fail any test that triggers an uncaught runtime error
test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw new Error(`Uncaught page error: ${err.message}`);
  });
  // The feed route calls the api; the shell tests only need it to answer
  await page.route('http://localhost:8080/api/v2/**', (route) =>
    route.fulfill({ json: [], headers: { 'access-control-allow-origin': '*' } }),
  );
});

test('landmarks, skip link and document title', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('Home · S3T Pulse');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('main')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);

  // The skip link is the first stop for keyboard users and moves focus into <main>
  await page.keyboard.press('Tab');
  const skip = page.getByRole('link', { name: 'Skip to main content' });
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('client-side navigation: aria-current, new title, focus moves to main', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Primary' });
  await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');

  await nav.getByRole('link', { name: 'Evidence feed' }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(page).toHaveTitle('Evidence feed · S3T Pulse');
  await expect(nav.getByRole('link', { name: 'Evidence feed' })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#main')).toBeFocused();
});

test('narrow layout: the menu button opens and closes the drawer (Esc returns focus)', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 720 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu' });
  const nav = page.getByRole('navigation', { name: 'Primary' });

  await expect(menu).toHaveAttribute('aria-expanded', 'false');
  await expect(nav).toBeHidden();

  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await nav.getByRole('link', { name: 'Home' }).focus();
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await expect(menu).toBeFocused();

  // Following a link also closes the drawer
  await menu.click();
  await nav.getByRole('link', { name: 'Evidence feed' }).click();
  await expect(page).toHaveURL(/\/feed$/);
  await expect(nav).toBeHidden();
});

test('wide layout: navigation is a sidebar, no menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Primary' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Menu' })).toBeHidden();
});

test('theme toggle: constant name, state via aria-pressed, remembered after reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  const toggle = page.getByRole('button', { name: 'Dark theme' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('unknown address shows a page-not-found view inside the shell', async ({ page }) => {
  await page.goto('/dossier/does-not-exist/extra');
  await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
  await expect(page).toHaveTitle('Page not found · S3T Pulse');
});

for (const scheme of ['dark', 'light'] as const) {
  test(`home page has no WCAG 2.2 A/AA violations (${scheme} theme, narrow and wide)`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      const result = await new AxeBuilder({ page }).withTags(WCAG).analyze();
      const summary = result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s)`);
      expect(summary, `${scheme} @ ${width}px\n${summary.join('\n')}`).toEqual([]);
    }
  });
}
test('error boundary: ?debug=sentry crash shows a recoverable alert, the rest of the page keeps working', async ({ page }) => {
  await page.goto('/?debug=sentry');
  page.removeAllListeners('pageerror'); // the thrown test error is expected here
  await page.getByRole('button', { name: 'Send test error to Sentry' }).click();

  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Something went wrong');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); // shell and page still rendered
  await alert.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByRole('button', { name: 'Send test error to Sentry' })).toBeVisible();

  // Without the flag the test button never appears
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Send test error to Sentry' })).toHaveCount(0);
});
