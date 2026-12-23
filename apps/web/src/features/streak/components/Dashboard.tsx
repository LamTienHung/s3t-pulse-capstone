import { useMemo } from 'react';
import { computeStandings, latestPlayedRound } from '../computeStandings';
import { computeStreak, toTeamResult } from '../computeStreak';
import { useMatchdayReplay } from '../useMatchdayReplay';
import { describeResult, fromBottomLabel, ordinal } from '../format';
import type { Season } from '../../../schemas/season';
import { FanStories } from './FanStories';
import { MatchdayReplay } from './MatchdayReplay';
import { RelegationTable } from './RelegationTable';
import { StreakCounter } from './StreakCounter';
import type { FanStory } from './StoryViewer';

interface DashboardProps {
  season: Season;
  updates: number;
  stale: boolean;
}

export function Dashboard({ season, updates, stale }: DashboardProps) {
  const { teams, matches, reactions, focusTeamId, relegationSpots } = season;
  const lastRound = latestPlayedRound(matches);
  const { state: replay, dispatch } = useMatchdayReplay(lastRound);
  const round = replay.round;

  const teamNames = useMemo(() => new Map(teams.map((t) => [t.id, t.name])), [teams]);
  const focusName = teamNames.get(focusTeamId) ?? focusTeamId;

  const streak = useMemo(() => computeStreak(matches, focusTeamId, round), [matches, focusTeamId, round]);
  const standings = useMemo(
    () => computeStandings(teams, matches, { upToRound: round, relegationSpots, focusTeamId }),
    [teams, matches, round, relegationSpots, focusTeamId],
  );

  // One story per played focus-team match that has reactions, newest first, up to the round shown
  const stories = useMemo<FanStory[]>(() => {
    return matches
      .filter((m) => m.status === 'played' && m.round <= round && (m.home === focusTeamId || m.away === focusTeamId))
      .sort((a, b) => b.round - a.round)
      .flatMap((m) => {
        if (m.status !== 'played') return [];
        const matchReactions = reactions.filter((r) => r.matchId === m.id);
        if (matchReactions.length === 0) return [];
        const result = toTeamResult(m, focusTeamId);
        return [{ matchId: m.id, title: `Round ${m.round} · ${describeResult(result, teamNames.get(result.opponentId) ?? result.opponentId)}`, reactions: matchReactions }];
      });
  }, [matches, reactions, round, focusTeamId, teamNames]);

  // Single polite live region for the whole dashboard: announced when the round or the data changes
  const focusMatch = matches.find((m) => m.round === round && (m.home === focusTeamId || m.away === focusTeamId));
  const roundResult =
    focusMatch?.status === 'played'
      ? `${focusName} ${describeResult(toTeamResult(focusMatch, focusTeamId), teamNames.get(focusMatch.home === focusTeamId ? focusMatch.away : focusMatch.home) ?? '')}`
      : `${focusName} did not play${focusMatch?.status === 'postponed' ? ' (match postponed)' : ''}`;
  const position = standings.focus ? `${ordinal(standings.focus.row.position)}, ${fromBottomLabel(standings.focus.fromBottom)}` : '';
  const announcement = `Round ${round}: ${roundResult}. Losing streak ${streak.current}. ${position}.${updates > 0 ? ' New results loaded.' : ''}`;

  return (
    <>
      <p className="sr-only" role="status" data-testid="announcer">
        {announcement}
      </p>
      {stale && (
        <p className="notice" role="note">
          Could not refresh the results. Showing the last data received.
        </p>
      )}
      <div className="grid">
        <StreakCounter teamName={focusName} streak={streak} teamNames={teamNames} />
        <MatchdayReplay state={replay} dispatch={dispatch} />
        <RelegationTable standings={standings} relegationSpots={relegationSpots} />
        <FanStories stories={stories} />
      </div>
    </>
  );
}