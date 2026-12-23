import { describe, expect, it } from 'vitest';
import { computeStandings, latestPlayedRound } from '../../src/features/streak/computeStandings';
import type { Match, Team } from '../../src/schemas/season';

const team = (id: string, name: string): Team => ({ id, name, shortName: name.slice(0, 3).toUpperCase() });
const teams = [team('a', 'Alpha'), team('b', 'Bravo'), team('c', 'Charlie'), team('d', 'Delta')];
let n = 0;
const game = (round: number, home: string, away: string, hg: number, ag: number): Match => ({
  id: `g${++n}`,
  round,
  kickoff: `2026-10-0${round}T19:00:00+07:00`,
  home,
  away,
  status: 'played',
  homeGoals: hg,
  awayGoals: ag,
});

describe('computeStandings', () => {
  it('awards 3 / 1 / 0 points and counts W D L, goals and goal difference', () => {
    const { rows } = computeStandings(teams, [game(1, 'a', 'b', 2, 0), game(1, 'c', 'd', 1, 1)], { upToRound: 1, relegationSpots: 1 });
    expect(rows.find((r) => r.teamId === 'a')).toMatchObject({ played: 1, won: 1, points: 3, goalDifference: 2, position: 1 });
    expect(rows.find((r) => r.teamId === 'c')).toMatchObject({ drawn: 1, points: 1 });
    expect(rows.find((r) => r.teamId === 'b')).toMatchObject({ lost: 1, points: 0, position: 4 });
  });

  it('tie-breaks: points → goal difference → goals scored → name', () => {
    const matches = [game(1, 'a', 'b', 3, 2), game(1, 'c', 'd', 1, 0)]; // a and c: 3 pts, GD +1; a scored more
    expect(computeStandings(teams, matches, { upToRound: 1, relegationSpots: 1 }).rows.map((r) => r.teamId)).toEqual(['a', 'c', 'b', 'd']);
    const level = [game(1, 'a', 'b', 1, 0), game(1, 'c', 'd', 1, 0)]; // identical records → alphabetical
    expect(computeStandings(teams, level, { upToRound: 1, relegationSpots: 1 }).rows.map((r) => r.teamId)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('ignores scheduled / postponed matches and rounds after upToRound', () => {
    const matches: Match[] = [
      game(1, 'a', 'b', 1, 0),
      { id: 'p', round: 1, kickoff: '2026-10-01T21:00:00+07:00', home: 'c', away: 'd', status: 'postponed' },
      game(2, 'b', 'a', 5, 0),
    ];
    const { rows } = computeStandings(teams, matches, { upToRound: 1, relegationSpots: 1 });
    expect(rows.find((r) => r.teamId === 'a')?.points).toBe(3);
    expect(rows.find((r) => r.teamId === 'c')?.played).toBe(0);
  });

  it('movement compares with the previous round (+ up, − down) and is 0 in round 1', () => {
    const matches = [game(1, 'a', 'b', 1, 0), game(1, 'c', 'd', 0, 0), game(2, 'b', 'a', 4, 0), game(2, 'd', 'c', 0, 0)];
    expect(computeStandings(teams, matches, { upToRound: 1, relegationSpots: 1 }).rows.every((r) => r.movement === 0)).toBe(true);
    const r2 = computeStandings(teams, matches, { upToRound: 2, relegationSpots: 1 }).rows;
    expect(r2.find((r) => r.teamId === 'b')).toMatchObject({ position: 1, movement: 3 }); // 4th → 1st
    expect(r2.find((r) => r.teamId === 'a')).toMatchObject({ position: 2, movement: -1 }); // 1st → 2nd
  });

  it('second from bottom: zone flag, fromBottom = 2 and the points gap to safety', () => {
    // a 6, c 3, b 1, d 0 → b is 2nd from bottom; with 2 relegation spots the lowest safe team is c (3 pts)
    const matches = [game(1, 'a', 'd', 2, 0), game(1, 'c', 'b', 1, 0), game(2, 'a', 'c', 1, 0), game(2, 'b', 'd', 1, 1)];
    const { focus, rows } = computeStandings(teams, matches, { upToRound: 2, relegationSpots: 2, focusTeamId: 'b' });
    expect(rows.map((r) => r.inRelegationZone)).toEqual([false, false, true, true]);
    expect(focus).toMatchObject({ fromBottom: 2, pointsFromSafety: 2, row: { teamId: 'b', position: 3 } });
  });

  it('a safe focus team is 0 points from safety', () => {
    const { focus } = computeStandings(teams, [game(1, 'a', 'b', 1, 0)], { upToRound: 1, relegationSpots: 1, focusTeamId: 'a' });
    expect(focus).toMatchObject({ pointsFromSafety: 0, fromBottom: 4 });
  });

  it('latestPlayedRound ignores scheduled rounds', () => {
    const matches: Match[] = [game(1, 'a', 'b', 0, 0), game(3, 'c', 'd', 0, 0), { id: 's', round: 4, kickoff: '2026-10-04T19:00:00+07:00', home: 'a', away: 'c', status: 'scheduled' }];
    expect(latestPlayedRound(matches)).toBe(3);
    expect(latestPlayedRound([])).toBe(0);
  });
});