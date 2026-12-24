// S3T Pulse verification (slide 45): `node scripts/verify.mjs` runs every gate CI runs.
// A check is VERIFIED only when its commands really exited with 0; the full output of a failure is printed.
// Fast gates run side by side first, the two browser gates after them.
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

function run(dir, script) {
  const label = `${dir}: npm run ${script}`;
  const started = Date.now();
  return new Promise((done) => {
    const child = spawn(`npm run ${script}`, { cwd: resolve(root, dir), shell: true });
    let output = '';
    child.stdout.on('data', (d) => (output += d));
    child.stderr.on('data', (d) => (output += d));
    child.on('error', (err) => done({ label, ok: false, output: String(err), seconds: 0 }));
    child.on('close', (code) => done({ label, ok: code === 0, output, seconds: (Date.now() - started) / 1000 }));
  });
}

const PHASES = [
  [
    ['1', 'apps/api', 'typecheck'],
    ['1', 'apps/web', 'typecheck'],
    ['1', 'packages/mcp-audit', 'typecheck'],
    ['1', 'tests/e2e', 'typecheck'],
    ['1', 'apps/api', 'lint'],
    ['1', 'apps/web', 'lint'],
    ['1', 'packages/mcp-audit', 'lint'],
    ['1', 'tests/e2e', 'lint'],
    ['2', 'apps/api', 'test'],
    ['3', 'packages/mcp-audit', 'test'],
    ['4', 'apps/web', 'test'],
    ['5', 'packages/mcp-audit', 'guard'],
  ],
  [
    ['4', 'tests/e2e', 'test'],
    ['5', 'apps/web', 'lighthouse'],
  ],
];
const CHECKS = {
  1: 'TypeScript strict + ESLint in 4 packages',
  2: 'Signed media, auth guard, Express 5 api tests',
  3: 'MCP server v2, transports, agent approval gate',
  4: 'Web unit tests + Playwright flows + axe WCAG',
  5: 'Secret scan, forbidden patterns, Lighthouse a11y',
};

const results = [];
for (const phase of PHASES) {
  results.push(...(await Promise.all(phase.map(async ([check, dir, script]) => ({ check, ...(await run(dir, script)) })))));
}

for (const [id, title] of Object.entries(CHECKS)) {
  const mine = results.filter((r) => r.check === id);
  console.log(`[CHECK ${id}] ${title} ${'.'.repeat(52 - title.length)} ${mine.every((r) => r.ok) ? '[VERIFIED]' : '[FAILED]'}`);
  for (const r of mine) console.log(`    ${r.ok ? 'ok  ' : 'FAIL'} ${r.label} (${r.seconds.toFixed(1)} s)`);
}

const failures = results.filter((r) => !r.ok);
for (const f of failures) console.error(`\n--- ${f.label} ---\n${f.output}`);
console.log(failures.length === 0 ? '\nSTATUS: ALL GATES PASSED' : `\nSTATUS: ${failures.length} GATE(S) FAILED`);
process.exitCode = failures.length === 0 ? 0 : 1;
