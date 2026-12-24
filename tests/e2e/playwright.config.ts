import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const PORT = 4174; // own port: never reuses an EX0 dev server on 5173 by mistake

// E2E config: starts a dedicated Vite server; the api is mocked in each test with page.route
export default defineConfig({
  testDir: '.',
  fullyParallel: true,
  forbidOnly: isCI, // a stray test.only must fail the pipeline
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',

  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry', // keep a trace only when a CI retry happens
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        // Optional: reuse an installed Chrome instead of downloading Playwright's Chromium
        launchOptions: process.env.BROWSER_EXECUTABLE ? { executablePath: process.env.BROWSER_EXECUTABLE } : {},
      },
    },
  ],

  webServer: {
    cwd: '../../apps/web', // the app under test; run `npm ci` there first
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 60_000,
    env: {
      // Fake public Firebase web config: the E2E flows never sign in, so Firebase is never contacted
      VITE_FIREBASE_API_KEY: 'e2e-fake-api-key',
      VITE_FIREBASE_AUTH_DOMAIN: 's3t-pulse-e2e.firebaseapp.com',
      VITE_FIREBASE_PROJECT_ID: 's3t-pulse-e2e',
      VITE_FIREBASE_APP_ID: '1:000000000000:web:e2e',
      // The api is intercepted by page.route, so this URL is never really contacted
      VITE_API_URL: 'http://localhost:8080',
      // Real-time off in E2E: deterministic feed, no external socket
      VITE_PUSHER_KEY: '',
      VITE_PUSHER_CLUSTER: '',
      // Sentry off in E2E: tests never send events
      VITE_SENTRY_DSN: '',
    },
  },
});