import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { computeStandings, latestPlayedRound } from '../../src/features/streak/computeStandings';
import { computeStreak } from '../../src/features/streak/computeStreak';
import { SeasonSchema } from '../../src/schemas/season';

const raw: unknown = JSON.parse(readFileSync('tests/fixtures/season-2026.json', 'utf8'));

describe('season data contract', () => {
  it('the shipped season file passes the schema', () => {
    expect(SeasonSchema.safeParse(raw).success).toBe(true);
  });

  // Each case appends ONE bad item to the real, valid season, so the only possible reason to fail is that item
  const season = SeasonSchema.parse(raw);
  const base = { id: 'extra', round: 14, kickoff: '2026-12-26T19:30:00+07:00', home: 'man-dan', away: 'nha-be' };
  const withMatch = (m: object) => ({ ...season, matches: [...season.matches, m] });

  it('control: appending a well-formed match is accepted', () => {
    expect(SeasonSchema.safeParse(withMatch({ ...base, status: 'scheduled' })).success).toBe(true);
  });

  it('rejects a played match without a score and a scheduled match with one', () => {
    expect(SeasonSchema.safeParse(withMatch({ ...base, status: 'played' })).success).toBe(false);
    expect(SeasonSchema.safeParse(withMatch({ ...base, status: 'scheduled', homeGoals: 1, awayGoals: 0 })).success).toBe(false);
  });

  it('rejects unknown team ids, self-matches, an unknown focus team and reactions to unknown matches', () => {
    expect(SeasonSchema.safeParse(withMatch({ ...base, status: 'scheduled', away: 'ghost-fc' })).success).toBe(false);
    expect(SeasonSchema.safeParse(withMatch({ ...base, status: 'scheduled', away: 'man-dan' })).success).toBe(false);
    expect(SeasonSchema.safeParse({ ...season, focusTeamId: 'ghost-fc' }).success).toBe(false);
    const orphan = { id: 'orphan', matchId: 'no-such-match', author: 'Uncle Tam', mood: 'resigned', text: 'Which match?' };
    expect(SeasonSchema.safeParse({ ...season, reactions: [...season.reactions, orphan] }).success).toBe(false);
  });

  it('the shipped data tells the expected story: 5 straight defeats, dropped to 2nd from bottom, 3 points from safety', () => {
    const live = latestPlayedRound(season.matches);
    expect(live).toBe(13);
    expect(computeStreak(season.matches, season.focusTeamId)).toMatchObject({ current: 5, longest: 5 });
    const { focus } = computeStandings(season.teams, season.matches, { upToRound: live, relegationSpots: season.relegationSpots, focusTeamId: season.focusTeamId });
    expect(focus).toMatchObject({ fromBottom: 2, pointsFromSafety: 3, row: { position: 7, points: 11, movement: -1 } });
  });
});