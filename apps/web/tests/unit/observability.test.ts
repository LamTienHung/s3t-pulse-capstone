import { beforeEach, describe, expect, it, vi } from 'vitest';

// Sentry and web-vitals are mocked: no network, no browser needed
vi.mock('@sentry/react', () => ({
  init: vi.fn(),
  setMeasurement: vi.fn(),
  setTag: vi.fn(),
}));
vi.mock('@sentry/react/react-router', () => ({
  reactRouterBrowserTracingIntegration: vi.fn(() => ({ name: 'ReactRouterBrowserTracing' })),
}));
vi.mock('web-vitals', () => ({ onLCP: vi.fn(), onINP: vi.fn(), onCLS: vi.fn() }));

const Sentry = await import('@sentry/react');
const SentryRouter = await import('@sentry/react/react-router');
const vitals = await import('web-vitals');
const { initObservability, trackCoreWebVitals } = await import('../../src/lib/observability');

beforeEach(() => {
  vi.clearAllMocks();
});

describe('initObservability', () => {
  it('stays off without a DSN (local dev, tests, CI)', () => {
    expect(initObservability({ MODE: 'test', VITE_SENTRY_DSN: '  ' })).toBe(false);
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(vitals.onLCP).not.toHaveBeenCalled();
  });

  it('initialises Sentry with React Router tracing and subscribes to LCP, INP and CLS', () => {
    const on = initObservability({
      MODE: 'production',
      VITE_SENTRY_DSN: 'https://public@o0.ingest.sentry.io/0',
      VITE_SENTRY_RELEASE: 'abc123',
    });
    expect(on).toBe(true);
    expect(SentryRouter.reactRouterBrowserTracingIntegration).toHaveBeenCalledOnce();
    expect(Sentry.init).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://public@o0.ingest.sentry.io/0',
        environment: 'production',
        release: 'abc123',
        tracesSampleRate: 1.0,
        dataCollection: { userInfo: false, cookies: false },
        integrations: [{ name: 'ReactRouterBrowserTracing' }],
        // never to the cross-origin api: its CORS preflight would reject sentry-trace / baggage
        tracePropagationTargets: [/^\/(?!\/)/],
      }),
    );
    expect(vitals.onLCP).toHaveBeenCalledWith(trackCoreWebVitals);
    expect(vitals.onINP).toHaveBeenCalledWith(trackCoreWebVitals);
    expect(vitals.onCLS).toHaveBeenCalledWith(trackCoreWebVitals);
  });
});

describe('trackCoreWebVitals', () => {
  it('sends LCP and INP in milliseconds', () => {
    trackCoreWebVitals({ name: 'LCP', value: 1800, rating: 'good' });
    trackCoreWebVitals({ name: 'INP', value: 320, rating: 'poor' });
    expect(Sentry.setMeasurement).toHaveBeenCalledWith('LCP', 1800, 'millisecond');
    expect(Sentry.setMeasurement).toHaveBeenCalledWith('INP', 320, 'millisecond');
    expect(Sentry.setTag).toHaveBeenCalledWith('cwv.inp', 'poor');
  });

  it('sends CLS as a unitless score, not milliseconds (contract slide 32 bug)', () => {
    trackCoreWebVitals({ name: 'CLS', value: 0.05 });
    expect(Sentry.setMeasurement).toHaveBeenCalledWith('CLS', 0.05, '');
    expect(Sentry.setTag).toHaveBeenCalledWith('cwv.cls', 'good'); // rating derived from the 0.1 budget
  });
});