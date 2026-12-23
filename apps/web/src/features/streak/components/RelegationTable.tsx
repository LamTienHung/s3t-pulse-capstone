import { useId } from 'react';
import type { StandingsResult } from '../computeStandings';
import { fromBottomLabel, ordinal, pluralize } from '../format';

interface RelegationTableProps {
  standings: StandingsResult;
  relegationSpots: number;
}

function Movement({ value }: { value: number }) {
  if (value === 0) {
    return (
      <>
        <span aria-hidden="true">–</span>
        <span className="sr-only">no change</span>
      </>
    );
  }
  const up = value > 0;
  return (
    <span className={up ? 'move move--up' : 'move move--down'}>
      <span aria-hidden="true">
        {up ? '▲' : '▼'}
        {Math.abs(value)}
      </span>
      <span className="sr-only">
        {up ? 'up' : 'down'} {pluralize(Math.abs(value), 'place')}
      </span>
    </span>
  );
}

export function RelegationTable({ standings, relegationSpots }: RelegationTableProps) {
  const titleId = useId();
  const { rows, focus, round } = standings;

  return (
    <section className="card table-card" aria-labelledby={titleId}>
      <h2 id={titleId}>Relegation table</h2>

      {focus && (
        <p className="focus-summary" data-testid="focus-summary">
          {focus.row.name} are <strong>{ordinal(focus.row.position)} of {rows.length}</strong> ({fromBottomLabel(focus.fromBottom)})
          {focus.row.inRelegationZone ? (
            <>
              , <strong>{pluralize(focus.pointsFromSafety, 'point')} from safety</strong>.
            </>
          ) : (
            <>, outside the relegation zone.</>
          )}
        </p>
      )}

      {/* Scrollable on small screens: focusable and named so keyboard users can scroll it */}
      <div className="table-scroll" role="region" aria-label="Standings table" tabIndex={0}>
        <table>
          <caption>
            Standings after round {round}. Bottom {relegationSpots} are relegated.
          </caption>
          <thead>
            <tr>
              <th scope="col">
                <abbr title="Position">Pos</abbr>
              </th>
              <th scope="col">Club</th>
              <th scope="col">
                <abbr title="Played">P</abbr>
              </th>
              <th scope="col">
                <abbr title="Won">W</abbr>
              </th>
              <th scope="col">
                <abbr title="Drawn">D</abbr>
              </th>
              <th scope="col">
                <abbr title="Lost">L</abbr>
              </th>
              <th scope="col">
                <abbr title="Goal difference">GD</abbr>
              </th>
              <th scope="col">
                <abbr title="Points">Pts</abbr>
              </th>
              <th scope="col">
                <abbr title="Change since the previous round">Move</abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isFocus = r.teamId === focus?.row.teamId;
              const className = [isFocus ? 'is-focus' : '', r.inRelegationZone ? 'is-zone' : ''].join(' ').trim() || undefined;
              return (
                <tr key={r.teamId} className={className} data-testid={`row-${r.teamId}`}>
                  <td>{r.position}</td>
                  <th scope="row">
                    {r.name}
                    {r.inRelegationZone && <span className="badge badge--zone">Drop zone</span>}
                  </th>
                  <td>{r.played}</td>
                  <td>{r.won}</td>
                  <td>{r.drawn}</td>
                  <td>{r.lost}</td>
                  <td>{r.goalDifference > 0 ? `+${r.goalDifference}` : r.goalDifference}</td>
                  <td>
                    <strong>{r.points}</strong>
                  </td>
                  <td>
                    <Movement value={r.movement} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}