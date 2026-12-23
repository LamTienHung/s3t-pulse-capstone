import { describe, expect, it } from 'vitest';
import { computeStreak } from '../../src/features/streak/computeStreak';
import type { Match } from '../../src/schemas/season';

// Tiny builder: one played / scheduled / postponed match per round, focus team "fc"
let day = 1;
const at = () => `2026-09-${String(day++).padStart(2, '0')}T19:30:00+07:00`;
const played = (round: number, fcGoals: number, oppGoals: number, venue: 'home' | 'away' = 'home'): Match =>
  venue === 'home'
    ? { id: `m${round}`, round, kickoff: at(), home: 'fc', away: 'opp', status: 'played', homeGoals: fcGoals, awayGoals: oppGoals }
    : { id: `m${round}`, round, kickoff: at(), home: 'opp', away: 'fc', status: 'played', homeGoals: oppGoals, awayGoals: fcGoals };
const postponed = (round: number): Match => ({ id: `m${round}`, round, kickoff: at(), home: 'fc', away: 'opp', status: 'postponed' });
const scheduled = (round: number): Match => ({ id: `m${round}`, round, kickoff: at(), home: 'fc', away: 'opp', status: 'scheduled' });

describe('computeStreak — streak-edge regressions', () => {
  it('no played matches → streak 0, no last result', () => {
    expect(computeStreak([scheduled(1), postponed(2)], 'fc')).toMatchObject({ current: 0, longest: 0, last: null, results: [] });
  });

  it('counts consecutive defeats from the most recent match backwards', () => {
    const s = computeStreak([played(1, 2, 0), played(2, 0, 1), played(3, 1, 3, 'away'), played(4, 0, 2)], 'fc');
    expect(s.current).toBe(3);
    expect(s.last).toMatchObject({ round: 4, outcome: 'L', goalsFor: 0, goalsAgainst: 2 });
  });

  it('a draw ends the run (a streak is defeats only)', () => {
    expect(computeStreak([played(1, 0, 1), played(2, 0, 1), played(3, 1, 1)], 'fc').current).toBe(0);
  });

  it('a win ends the run and the next defeat starts again at 1', () => {
    expect(computeStreak([played(1, 0, 1), played(2, 0, 1), played(3, 2, 1), played(4, 0, 3)], 'fc').current).toBe(1);
  });

  it('a postponed match in the middle does not break the run', () => {
    expect(computeStreak([played(1, 0, 1), postponed(2), played(3, 0, 2)], 'fc').current).toBe(2);
  });

  it('a scheduled (future) match after the run is ignored', () => {
    expect(computeStreak([played(1, 0, 1), played(2, 1, 2), scheduled(3)], 'fc').current).toBe(2);
  });

  it('input order does not matter: matches are sorted by kickoff first', () => {
    const ordered = [played(1, 2, 0), played(2, 0, 1), played(3, 0, 1)];
    const shuffled = [ordered[2], ordered[0], ordered[1]].filter((m): m is Match => m !== undefined);
    expect(computeStreak(shuffled, 'fc')).toEqual(computeStreak(ordered, 'fc'));
  });

  it('home and away scores are read from the focus team side', () => {
    // fc wins 2–1 away (stored as home 1 – away 2): not a defeat
    expect(computeStreak([played(1, 2, 1, 'away')], 'fc')).toMatchObject({ current: 0, last: { venue: 'away', outcome: 'W' } });
  });

  it('every match lost → streak equals matches played; longest tracks the season record', () => {
    expect(computeStreak([played(1, 0, 1), played(2, 0, 2), played(3, 1, 4)], 'fc')).toMatchObject({ current: 3, longest: 3 });
    const s = computeStreak([played(1, 0, 1), played(2, 0, 1), played(3, 0, 1), played(4, 1, 0), played(5, 0, 1)], 'fc');
    expect(s).toMatchObject({ current: 1, longest: 3 });
  });

  it('upToRound replays the season as it stood after that round', () => {
    const season = [played(1, 0, 1), played(2, 0, 1), played(3, 3, 0), played(4, 0, 1)];
    expect(computeStreak(season, 'fc', 2).current).toBe(2);
    expect(computeStreak(season, 'fc', 3).current).toBe(0);
    expect(computeStreak(season, 'fc').current).toBe(1);
  });

  it('matches of other teams are ignored', () => {
    const other: Match = { id: 'x1', round: 1, kickoff: at(), home: 'a', away: 'b', status: 'played', homeGoals: 0, awayGoals: 5 };
    expect(computeStreak([other], 'fc').results).toEqual([]);
  });
});