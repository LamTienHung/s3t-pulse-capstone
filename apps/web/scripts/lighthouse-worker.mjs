// Audits the routes given on the command line, one after another, in its own Chrome.
// Lighthouse keeps global state, so lighthouse.mjs runs several of these processes instead of parallel calls.
// Usage: node lighthouse-worker.mjs <origin> <reportDir> <name=path> [<name=path> …]
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as chromeLauncher from 'chrome-launcher';
import lighthouse from 'lighthouse';

const MIN_ACCESSIBILITY = 95;
const [origin, reportDir, ...routes] = process.argv.slice(2);
const percent = (category) => (typeof category?.score === 'number' ? Math.round(category.score * 100) : null);

const chrome = await chromeLauncher.launch({
  chromePath: process.env.BROWSER_EXECUTABLE || undefined,
  chromeFlags: ['--headless=new', '--no-sandbox'],
});

try {
  for (const route of routes) {
    const [name, path] = route.split('=');
    const result = await lighthouse(`${origin}${path}`, {
      port: chrome.port,
      output: 'html',
      logLevel: 'error',
      // No performance score here: it would depend on how busy this machine is.
      // Performance is measured on the live site (PageSpeed, Sentry Web Vitals).
      onlyCategories: ['accessibility', 'best-practices', 'seo'],
      throttlingMethod: 'provided',
    });
    if (!result || result.lhr.runtimeError) throw new Error(`${path}: ${result?.lhr.runtimeError?.message ?? 'no result'}`);

    await writeFile(resolve(reportDir, `${name}.html`), String(result.report));
    const { accessibility, 'best-practices': bestPractices, seo } = result.lhr.categories;
    const score = percent(accessibility); // null = could not be computed: a failure, never a pass
    const ok = score !== null && score >= MIN_ACCESSIBILITY;
    if (!ok) process.exitCode = 1;
    console.log(
      `${ok ? 'PASS' : 'FAIL'}  ${path.padEnd(34)} accessibility ${score}  best-practices ${percent(bestPractices)}  seo ${percent(seo)}`,
    );
  }
} finally {
  await chrome.kill();
}
