// Turns the output of a real command into evidence/<name>.png (plus the raw .txt next to it).
// Usage: node scripts/evidence.mjs <m3/01-name> <working dir> <command…>
// The picture states the command, commit, date and exit code; it is a rendering of the captured output.
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

const root = resolve(import.meta.dirname, '..');
const { chromium } = createRequire(resolve(root, 'tests/e2e/package.json'))('@playwright/test');
const [name, dir, ...rest] = process.argv.slice(2);
const command = rest.join(' ');

const { output, code } = await new Promise((done) => {
  const child = spawn(command, { cwd: resolve(root, dir), shell: true, env: { ...process.env, FORCE_COLOR: '0' } });
  let text = '';
  child.stdout.on('data', (d) => (text += d));
  child.stderr.on('data', (d) => (text += d));
  child.on('close', (exit) => done({ output: text, code: exit }));
});

const commit = execSync('git rev-parse --short HEAD', { cwd: root }).toString().trim();
// Local folder names are personal data and say nothing about the result
const clean = stripVTControlCharacters(output).replaceAll(root, '<repo>').replaceAll(root.replaceAll('\\', '/'), '<repo>').trim();
const text = `${dir}> ${command}\n\n${clean}\n\nexit code ${code} · commit ${commit} · ${new Date().toISOString()}`;

const target = resolve(root, 'evidence', name);
mkdirSync(dirname(target), { recursive: true });
writeFileSync(`${target}.txt`, `${text}\n`);

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const browser = await chromium.launch({ executablePath: process.env.BROWSER_EXECUTABLE || undefined });
const page = await browser.newPage({ viewport: { width: 1200, height: 300 }, deviceScaleFactor: 1.5 });
await page.setContent(
  `<pre style="margin:0;padding:20px;background:#0d1117;color:#e6edf3;font:14px/1.45 Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere">${escape(text)}</pre><style>body{margin:0}</style>`,
);
await page.screenshot({ path: `${target}.png`, fullPage: true });
await browser.close();
console.log(`evidence/${name}.png (exit ${code})`);
process.exitCode = code ?? 1;
