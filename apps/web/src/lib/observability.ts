import * as Sentry from '@sentry/react';
import { reactRouterBrowserTracingIntegration } from '@sentry/react/react-router';
import { onCLS, onINP, onLCP } from 'web-vitals';

// Core Web Vitals budgets ("good" thresholds): LCP < 2.5 s, INP < 200 ms, CLS < 0.1
export const CWV_BUDGETS = { LCP: 2500, INP: 200, CLS: 0.1 } as const;

export interface ObservabilityEnv {
  readonly MODE: string;
  readonly VITE_SENTRY_DSN?: string;
  readonly VITE_SENTRY_ENVIRONMENT?: string;
  readonly VITE_SENTRY_RELEASE?: string;
}

// Contract: Lab 6 Part 2, slide 32. Returns false (Sentry off) when no DSN is configured,
// so local dev without a DSN, unit tests, E2E and CI never send events.
export function initObservability(env: ObservabilityEnv = import.meta.env): boolean {
  const dsn = env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    environment: env.VITE_SENTRY_ENVIRONMENT || env.MODE,
    release: env.VITE_SENTRY_RELEASE || undefined, // git SHA injected by the deploy workflow
    // Page-load / navigation spans named after the route pattern (e.g. /dossier/:id) + LCP, INP, CLS
    integrations: [reactRouterBrowserTracingIntegration()],
    tracesSampleRate: 1.0,
    // Trace headers only to same-origin relative URLs. The api is another origin and its CORS
    // allowlist accepts only Content-Type and Authorization, so adding sentry-trace / baggage
    // headers to api calls would make every preflight fail.
    tracePropagationTargets: [/^\/(?!\/)/],
    // Sentry v11 replaced sendDefaultPii with dataCollection: no user fields, no cookies
    dataCollection: { userInfo: false, cookies: false },
  });

  onLCP(trackCoreWebVitals);
  onINP(trackCoreWebVitals);
  onCLS(trackCoreWebVitals);
  return true;
}

export interface VitalSample {
  name: string;
  value: number;
  rating?: 'good' | 'needs-improvement' | 'poor';
}

// LCP and INP are durations; CLS is a unitless layout-shift score, so it must not be sent as milliseconds
export function trackCoreWebVitals(metric: VitalSample): void {
  const unit = metric.name === 'CLS' ? '' : 'millisecond';
  Sentry.setMeasurement(metric.name, metric.value, unit);

  if (metric.name === 'LCP' || metric.name === 'INP' || metric.name === 'CLS') {
    const rating = metric.rating ?? (metric.value <= CWV_BUDGETS[metric.name] ? 'good' : 'poor');
    Sentry.setTag(`cwv.${metric.name.toLowerCase()}`, rating); // searchable in Sentry: cwv.inp:poor
  }
}