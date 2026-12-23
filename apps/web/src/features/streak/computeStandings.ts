import type { Match, Team } from '../../schemas/season';

export interface StandingRow {
  position: number;
  teamId: string;
  name: string;
  shortName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Places gained (+) or lost (−) since the previous round; 0 in round 1 */
  movement: number;
  inRelegationZone: boolean;
}

export interface FocusSummary {
  row: StandingRow;
  /** 1 = bottom, 2 = second from bottom, … */
  fromBottom: number;
  /** Points needed to draw level with the lowest-placed team outside the relegation zone (0 if already safe) */
  pointsFromSafety: number;
}

export interface StandingsResult {
  round: number;
  rows: StandingRow[];
  focus: FocusSummary | null;
}

const POINTS = { win: 3, draw: 1 } as const;

function table(teams: readonly Team[], matches: readonly Match[], upToRound: number): Omit<StandingRow, 'movement' | 'inRelegationZone'>[] {
  const stats = new Map(
    teams.map((t) => [t.id, { teamId: t.id, name: t.name, shortName: t.shortName, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 }]),
  );

  for (const m of matches) {
    if (m.status !== 'played' || m.round > upToRound) continue;
    const sides = [
      [m.home, m.homeGoals, m.awayGoals],
      [m.away, m.awayGoals, m.homeGoals],
    ] as const;
    for (const [teamId, scored, conceded] of sides) {
      const s = stats.get(teamId);
      if (!s) continue; // unknown ids are rejected by the schema; ignore defensively
      s.played += 1;
      s.goalsFor += scored;
      s.goalsAgainst += conceded;
      if (scored > conceded) s.won += 1;
      else if (scored === conceded) s.drawn += 1;
      else s.lost += 1;
    }
  }

  return [...stats.values()]
    .map((s) => ({ ...s, goalDifference: s.goalsFor - s.goalsAgainst, points: s.won * POINTS.win + s.drawn * POINTS.draw }))
    // Tie-breaks: points → goal difference → goals scored → name (stable and documented)
    .sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor || a.name.localeCompare(b.name))
    .map((s, i) => ({ ...s, position: i + 1 }));
}

export function computeStandings(
  teams: readonly Team[],
  matches: readonly Match[],
  options: { upToRound: number; relegationSpots: number; focusTeamId?: string },
): StandingsResult {
  const { upToRound, relegationSpots, focusTeamId } = options;
  const now = table(teams, matches, upToRound);
  const before = upToRound > 1 ? table(teams, matches, upToRound - 1) : null;
  const previousPosition = new Map(before?.map((r) => [r.teamId, r.position]));
  const firstRelegated = teams.length - relegationSpots + 1;

  const rows: StandingRow[] = now.map((r) => ({
    ...r,
    movement: before ? (previousPosition.get(r.teamId) ?? r.position) - r.position : 0,
    inRelegationZone: r.position >= firstRelegated,
  }));

  const focusRow = focusTeamId ? rows.find((r) => r.teamId === focusTeamId) : undefined;
  const lastSafe = rows[firstRelegated - 2]; // lowest-placed team outside the zone
  const focus: FocusSummary | null = focusRow
    ? {
        row: focusRow,
        fromBottom: rows.length - focusRow.position + 1,
        pointsFromSafety: focusRow.inRelegationZone && lastSafe ? lastSafe.points - focusRow.points : 0,
      }
    : null;

  return { round: upToRound, rows, focus };
}

/** Highest round that has at least one played match (the "live" round) */
export function latestPlayedRound(matches: readonly Match[]): number {
  return matches.reduce((max, m) => (m.status === 'played' && m.round > max ? m.round : max), 0);
}