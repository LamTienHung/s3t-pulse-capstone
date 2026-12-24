import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { useAuthActions, useAuthState } from '../../context/AuthContext';
import { useLiveChannel } from '../../hooks/useLiveChannel';
import { useRovingFocus } from '../../hooks/useRovingFocus';
import { apiFetch } from '../../lib/http';
import { ReelListSchema, ReelSchema, type Reel } from '../../schemas/reel';
import { ReelPlayer } from './ReelPlayer';
import { ReelUploadForm } from './ReelUploadForm';
import { initialReelsState, reelsReducer } from './reelsReducer';
import './reels.css';

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

// Track A: Reels. Vertical, snap-scrolling clips; new reels arrive live through the change stream.
export function ReelsPage() {
  const { user } = useAuthState();
  const { openAuth } = useAuthActions();
  const [state, dispatch] = useReducer(reelsReducer, initialReelsState);
  const [loadError, setLoadError] = useState<string | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const listRef = useRef<HTMLOListElement>(null);
  const onListKeyDown = useRovingFocus(listRef, '[data-reel-item]');

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/v2/reels', ReelListSchema, { signal: controller.signal })
      .then((reels) => dispatch({ type: 'loaded', reels }))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(err instanceof Error ? err.message : 'Could not load reels');
      });
    return () => controller.abort();
  }, []);

  const onRemote = useCallback((raw: unknown) => {
    const parsed = ReelSchema.safeParse(raw); // runtime boundary: malformed events are ignored
    if (parsed.success) dispatch({ type: 'inserted', reel: parsed.data });
  }, []);
  const live = useLiveChannel('reels', 'inserted', onRemote);

  const onPublished = useCallback((reel: Reel) => dispatch({ type: 'inserted', reel }), []);

  return (
    <div className="reels-page">
      <h1>Reels</h1>
      <p className="page-intro">
        Short handcam clips from the community. Use the arrow keys to move between reels; each one plays only while it is on screen.
      </p>

      {user ? (
        <ReelUploadForm user={user} onPublished={onPublished} />
      ) : (
        <p className="hint">
          Sign in to share a reel.{' '}
          <button type="button" onClick={() => openAuth('signin')}>
            Sign in
          </button>
        </p>
      )}

      <p className="live-status" aria-live="polite">
        {live ? '● Live updates on' : '○ Live updates off'}
      </p>

      {loadError && (
        <p role="alert" className="error">
          {loadError}
        </p>
      )}
      {state.loaded && state.reels.length === 0 && <p className="hint">No reels yet.</p>}

      {/* Keyboard: Tab reaches the first reel, ↑/↓ move between reels, Home/End jump */}
      <ol ref={listRef} className="reel-list" aria-label="Reels" onKeyDown={onListKeyDown}>
        {state.reels.map((reel, index) => (
          <li key={reel._id} className="reel-list__item">
            <ReelPlayer reel={reel} reducedMotion={reducedMotion} first={index === 0} />
          </li>
        ))}
      </ol>
    </div>
  );
}