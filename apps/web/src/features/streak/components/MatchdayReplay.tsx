import { useId, type Dispatch } from 'react';
import type { ReplayAction, ReplayState } from '../replayReducer';

interface MatchdayReplayProps {
  state: ReplayState;
  dispatch: Dispatch<ReplayAction>;
}

// Replay controls. Auto-play never starts by itself and can always be paused (WCAG 2.2.2);
// its accessible name stays "Auto-play" and the state is exposed with aria-pressed.
export function MatchdayReplay({ state, dispatch }: MatchdayReplayProps) {
  const titleId = useId();
  const sliderId = useId();
  const { round, lastRound, playing } = state;
  const isLive = round === lastRound;

  return (
    <section className="card replay" aria-labelledby={titleId}>
      <h2 id={titleId}>Matchday replay</h2>
      <p className="replay__status">
        Showing the season after <strong>round {round}</strong> of {lastRound}
        {isLive && <span className="badge badge--live">Live</span>}
      </p>

      <div className="replay__controls">
        <button type="button" onClick={() => dispatch({ type: 'step', delta: -1 })} disabled={round <= 1}>
          Previous round
        </button>
        <button type="button" aria-pressed={playing} onClick={() => dispatch({ type: 'togglePlay' })} disabled={lastRound <= 1}>
          Auto-play
        </button>
        <button type="button" onClick={() => dispatch({ type: 'step', delta: 1 })} disabled={round >= lastRound}>
          Next round
        </button>
        <button type="button" onClick={() => dispatch({ type: 'goTo', round: lastRound })} disabled={isLive}>
          Latest round
        </button>
      </div>

      <label htmlFor={sliderId} className="replay__label">
        Round
      </label>
      <input
        id={sliderId}
        type="range"
        min={1}
        max={Math.max(lastRound, 1)}
        value={round}
        aria-valuetext={`Round ${round} of ${lastRound}`}
        onChange={(e) => dispatch({ type: 'goTo', round: Number(e.currentTarget.value) })}
      />
    </section>
  );
}