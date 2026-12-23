interface ErrorFallbackProps {
  resetError: () => void;
  eventId?: string;
}

// Shown by Sentry.ErrorBoundary: the crash is already reported, the user gets a way back
export function ErrorFallback({ resetError, eventId }: ErrorFallbackProps) {
  return (
    <div className="error-card" role="alert">
      <h2>Something went wrong</h2>
      <p>The error has been reported{eventId ? ` (reference ${eventId.slice(0, 8)})` : ''}. You can try again.</p>
      <button type="button" onClick={resetError}>
        Try again
      </button>
    </div>
  );
}