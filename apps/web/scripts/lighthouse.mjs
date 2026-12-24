// `npm run lighthouse`: production build → Lighthouse on every route → fail below 95 for accessibility
// (threshold in lighthouse-worker.mjs). Reports: .lighthouseci/<route>.html. CI runs exactly this command.
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { build } from 'vite';
import { DOSSIER_ID, startServer } from './lighthouse-server.mjs';

const WORKERS = 3;
const PORT = 4175;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const webRoot = resolve(import.meta.dirname, '..');
const outDir = resolve(webRoot, 'dist-lighthouse'); // separate from dist/: this build has fake env values
const reportDir = resolve(webRoot, '.lighthouseci');

const ROUTES = [
  'home=/',
  'feed=/feed',
  'reels=/reels',
  'dossiers=/dossiers',
  `dossier=/dossier/${DOSSIER_ID}`,
  'streak=/streak',
];

// Fake public config; process env wins over apps/web/.env, so no real project is ever contacted
Object.assign(process.env, {
  VITE_FIREBASE_API_KEY: 'fake-lighthouse-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 's3t-pulse-lighthouse.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 's3t-pulse-lighthouse',
  VITE_FIREBASE_APP_ID: '1:000000000000:web:lighthouse',
  VITE_API_URL: ORIGIN,
  VITE_PUSHER_KEY: '',
  VITE_PUSHER_CLUSTER: '',
  VITE_SENTRY_DSN: '',
});

await build({ root: webRoot, logLevel: 'error', build: { outDir, emptyOutDir: true } });
await mkdir(reportDir, { recursive: true });
const server = await startServer(PORT, outDir);

function audit(routes) {
  return new Promise((done) => {
    const worker = resolve(import.meta.dirname, 'lighthouse-worker.mjs');
    const child = spawn(process.execPath, [worker, ORIGIN, reportDir, ...routes], { stdio: 'inherit' });
    child.on('error', () => done(1));
    child.on('close', (code) => done(code ?? 1));
  });
}

const groups = Array.from({ length: WORKERS }, (_, w) => ROUTES.filter((_route, i) => i % WORKERS === w));
const codes = await Promise.all(groups.map(audit));
server.closeAllConnections();
server.close();

if (codes.some((code) => code !== 0)) {
  console.error('Lighthouse gate failed: every route needs an accessibility score of at least 95.');
  process.exitCode = 1;
}
