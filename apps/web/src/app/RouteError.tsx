import * as Sentry from '@sentry/react';
import { useEffect } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

// Shown by React Router when a route fails to render or load. React Router catches the error
// itself, so it would never reach Sentry: report it here (no-op when Sentry is off).
export function RouteError() {
  const error = useRouteError();

  useEffect(() => {
    if (!isRouteErrorResponse(error)) Sentry.captureException(error);
  }, [error]);

  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : 'Something went wrong while showing this page.';

  return (
    <main id="main" className="app-main">
      <h1>Something went wrong</h1>
      <p role="alert">{message}</p>
      <p>
        <Link to="/">Back to the home page</Link>
      </p>
    </main>
  );
}