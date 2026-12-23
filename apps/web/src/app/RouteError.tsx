import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

// Shown by React Router when a route fails to render or load
export function RouteError() {
  const error = useRouteError();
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