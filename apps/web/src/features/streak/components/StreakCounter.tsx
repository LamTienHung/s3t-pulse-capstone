import { useId } from 'react';
import type { StreakSummary } from '../computeStreak';
import { describeResult, pluralize } from '../format';

interface StreakCounterProps {
  teamName: string;
  streak: StreakSummary;
  teamNames: ReadonlyMap<string, string>;
}

const OUTCOME_WORD = { W: 'Won', D: 'Drew', L: 'Lost' } as const;

// The headline number. Not a live region itself: the page-level status message announces changes once.
export function StreakCounter({ teamName, streak, teamNames }: StreakCounterProps) {
  const titleId = useId();
  const form = streak.results.slice(-5);
  const last = streak.last;

  return (
    <section className="card streak" aria-labelledby={titleId}>
      <h2 id={titleId}>Losing streak</h2>
      <p className="streak__value">
        <span className="streak__number" data-testid="streak-number">
          {streak.current}
        </span>
        <span className="streak__unit">consecutive league {streak.current === 1 ? 'defeat' : 'defeats'}</span>
      </p>
      <p className="streak__meta">
        Season worst: {pluralize(streak.longest, 'defeat')} in a row
        {last && (
          <>
            {' · '}Last match: {teamName} {describeResult(last, teamNames.get(last.opponentId) ?? last.opponentId)}
          </>
        )}
      </p>

      {form.length > 0 && (
        <>
          <h3 className="form__title">Form, last {form.length} (oldest first)</h3>
          <ol className="form">
            {form.map((r) => (
              <li key={r.matchId} className={`form__item form__item--${r.outcome}`}>
                <span aria-hidden="true">{r.outcome}</span>
                <span className="sr-only">
                  {OUTCOME_WORD[r.outcome]} {r.goalsFor}–{r.goalsAgainst} against {teamNames.get(r.opponentId) ?? r.opponentId}, round {r.round}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}