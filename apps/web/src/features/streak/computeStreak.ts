import type { Match, PlayedMatch } from '../../schemas/season';

export type Outcome = 'W' | 'D' | 'L';

export interface TeamResult {
  matchId: string;
  round: number;
  kickoff: string;
  opponentId: string;
  venue: 'home' | 'away';
  goalsFor: number;
  goalsAgainst: number;
  outcome: Outcome;
}

export interface StreakSummary {
  /** Consecutive league defeats counted back from the most recent played match */
  current: number;
  /** Longest run of consecutive defeats so far this season */
  longest: number;
  /** Played matches, oldest first */
  results: TeamResult[];
  /** Most recent played match, if any */
  last: TeamResult | null;
}

// Chronological order: kickoff time first, then round, then id (a stable tie-break for identical kickoffs)
function byKickoff(a: Match, b: Match): number {
  return Date.parse(a.kickoff) - Date.parse(b.kickoff) || a.round - b.round || a.id.localeCompare(b.id);
}

export function toTeamResult(match: PlayedMatch, teamId: string): TeamResult {
  const home = match.home === teamId;
  const goalsFor = home ? match.homeGoals : match.awayGoals;
  const goalsAgainst = home ? match.awayGoals : match.homeGoals;
  return {
    matchId: match.id,
    round: match.round,
    kickoff: match.kickoff,
    opponentId: home ? match.away : match.home,
    venue: home ? 'home' : 'away',
    goalsFor,
    goalsAgainst,
    outcome: goalsFor > goalsAgainst ? 'W' : goalsFor === goalsAgainst ? 'D' : 'L',
  };
}

/**
 * Losing-streak rules (each one has a regression test):
 * - only `played` matches count; `scheduled` and `postponed` ones are skipped and never break a run;
 * - a draw or a win ends the run (a streak is consecutive *defeats*);
 * - input order does not matter: matches are sorted chronologically first;
 * - `upToRound` replays the season as it stood after that round.
 */
export function computeStreak(matches: readonly Match[], teamId: string, upToRound = Infinity): StreakSummary {
  const results = matches
    .filter((m): m is PlayedMatch => m.status === 'played' && m.round <= upToRound && (m.home === teamId || m.away === teamId))
    .sort(byKickoff)
    .map((m) => toTeamResult(m, teamId));

  let longest = 0;
  let run = 0;
  for (const r of results) {
    run = r.outcome === 'L' ? run + 1 : 0;
    longest = Math.max(longest, run);
  }

  return { current: run, longest, results, last: results.at(-1) ?? null };
}