import { useState } from 'react';

// Visible only with ?debug=sentry: throws during render so Sentry.ErrorBoundary reports a real error.
// Used to capture the "error reached Sentry" evidence on the live site.
export function SentryTestButton() {
  const [crash, setCrash] = useState(false);
  if (crash) throw new Error('S3T Pulse Sentry test error (manual trigger via ?debug=sentry)');
  return (
    <button type="button" className="debug-button" onClick={() => setCrash(true)}>
      Send test error to Sentry
    </button>
  );
}