import * as Sentry from '@sentry/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import { ErrorFallback } from './app/ErrorFallback';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { applyTheme, initialTheme } from './context/theme';
import { initObservability } from './lib/observability';
import { createAppRouter } from './router';
import './styles/tokens.css';
import './styles/app.css';
import './styles/shell.css';

// Sentry first, so errors during the first render are captured too (no-op without a DSN)
initObservability();

// Apply the theme before the first paint so the page never flashes the wrong colors
applyTheme(initialTheme());

const router = createAppRouter();

const container = document.getElementById('root');
if (!container) throw new Error('Root container missing');

// React 19 root API. Uncaught and recoverable errors go through Sentry's React 19 handlers;
// the outer boundary catches crashes in the providers, route errors are handled by RouteError.
createRoot(container, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={({ resetError, eventId }) => <ErrorFallback resetError={resetError} eventId={eventId} />}>
      <ThemeProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ThemeProvider>
    </Sentry.ErrorBoundary>
  </StrictMode>,
);