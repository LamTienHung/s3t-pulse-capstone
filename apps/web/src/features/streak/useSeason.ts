import * as Sentry from '@sentry/react';
import { useCallback, useEffect, useState } from 'react';
import { loadSeason } from './loadSeason';
import type { Season } from '../../schemas/season';

export type SeasonState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; season: Season; updates: number; stale: boolean };

export const POLL_MS = 60_000;

// Loads the season, then re-checks it every minute while the tab is visible.
// New results (a changed `updatedAt`) replace the data in place: no reload, no duplicate rows.
export function useSeason(pollMs = POLL_MS) {
  const [state, setState] = useState<SeasonState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let shownUpdatedAt: string | null = null;

    const load = async (initial: boolean) => {
      try {
        const season = await loadSeason(controller.signal);
        if (season.updatedAt === shownUpdatedAt) {
          setState((s) => (s.status === 'ready' && s.stale ? { ...s, stale: false } : s));
          return;
        }
        shownUpdatedAt = season.updatedAt;
        setState((s) => ({ status: 'ready', season, updates: s.status === 'ready' ? s.updates + 1 : 0, stale: false }));
      } catch (err) {
        if (controller.signal.aborted) return; // unmount or retry, not a failure
        Sentry.captureException(err); // no-op when Sentry is off
        const message = err instanceof Error ? err.message : 'Unknown error';
        // A failed first load is an error screen; a failed poll keeps the last good data, marked stale
        setState((s) => (initial || s.status !== 'ready' ? { status: 'error', message } : { ...s, stale: true }));
      }
    };

    void load(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(false);
    }, pollMs);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [attempt, pollMs]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((a) => a + 1);
  }, []);

  return { state, retry };
}