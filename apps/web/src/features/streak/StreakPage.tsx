import { Dashboard } from './components/Dashboard';
import { useSeason } from './useSeason';
import './streak.css';

// Track B: Man Dan FC Crisis Tracker (Lab 6 HW3), now reading the season from apps/api
export function StreakPage() {
  const { state, retry } = useSeason();
  const season = state.status === 'ready' ? state.season : null;

  return (
    <div className="streak-page">
      <h1>Man Dan FC Crisis Tracker</h1>
      {/* Always rendered (placeholder while loading) so the heading block never changes height: no layout shift (CLS) */}
      <p className="streak-page__updated">
        {season ? (
          <>
            {season.league} {season.season} · data updated{' '}
            <time dateTime={season.updatedAt}>
              {new Date(season.updatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
            </time>
            {' · '}checks for new results every minute
          </>
        ) : (
          'Loading the latest results…'
        )}
      </p>

      {state.status === 'loading' && (
        <p className="card" role="status">
          Loading season data…
        </p>
      )}
      {state.status === 'error' && (
        <div className="card card--error" role="alert">
          <h2>Results could not be loaded</h2>
          <p>{state.message}</p>
          <button type="button" onClick={retry}>
            Try again
          </button>
        </div>
      )}
      {state.status === 'ready' && <Dashboard season={state.season} updates={state.updates} stale={state.stale} />}
    </div>
  );
}