import * as Sentry from '@sentry/react';
import { useSearchParams } from 'react-router';
import { ErrorFallback } from './ErrorFallback';
import { SentryTestButton } from './SentryTestButton';

// Rendered on every page; shows the Sentry test button only when the URL has ?debug=sentry.
// Its own error boundary keeps the rest of the page working after the test crash.
export function DebugTools() {
  const [params] = useSearchParams();
  if (params.get('debug') !== 'sentry') return null;

  return (
    <Sentry.ErrorBoundary fallback={({ resetError, eventId }) => <ErrorFallback resetError={resetError} eventId={eventId} />}>
      <SentryTestButton />
    </Sentry.ErrorBoundary>
  );
}