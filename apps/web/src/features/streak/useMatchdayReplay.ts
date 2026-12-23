import { useEffect, useReducer } from 'react';
import { initReplay, replayReducer } from './replayReducer';

export const TICK_MS = 1500;

// Replay timer: one round every 1.5 s while auto-play is on; the reducer stops it on the live round
export function useMatchdayReplay(lastRound: number) {
  const [state, dispatch] = useReducer(replayReducer, lastRound, initReplay);

  // New results from the poller move the live round
  useEffect(() => {
    dispatch({ type: 'sync', lastRound });
  }, [lastRound]);

  useEffect(() => {
    if (!state.playing) return;
    const timer = window.setInterval(() => dispatch({ type: 'tick' }), TICK_MS);
    return () => window.clearInterval(timer);
  }, [state.playing]);

  return { state, dispatch };
}