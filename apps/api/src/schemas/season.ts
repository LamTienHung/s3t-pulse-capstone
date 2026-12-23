import { z } from 'zod';

// Runtime contract for a league season (same contract as Lab 6 HW3).
// It is checked twice: before the seed script writes a season, and again before the API serves it.

// URL-safe key of a stored season, e.g. "s3t-league-2026"
export const SeasonSlugSchema = z.string().regex(/^[a-z0-9-]{3,40}$/, 'lowercase slug');

const Id = z.string().regex(/^[a-z0-9-]+$/, 'lowercase id');
const Goals = z.number().int().min(0).max(30);

export const TeamSchema = z.strictObject({
  id: Id,
  name: z.string().min(2).max(40),
  shortName: z.string().min(2).max(4),
});

const MatchBase = {
  id: Id,
  round: z.number().int().min(1).max(60),
  kickoff: z.iso.datetime({ offset: true }),
  home: Id,
  away: Id,
};

// A played match must carry a score; scheduled / postponed matches must not
export const MatchSchema = z.discriminatedUnion('status', [
  z.strictObject({ ...MatchBase, status: z.literal('played'), homeGoals: Goals, awayGoals: Goals }),
  z.strictObject({ ...MatchBase, status: z.literal('scheduled') }),
  z.strictObject({ ...MatchBase, status: z.literal('postponed') }),
]);

export const ReactionSchema = z.strictObject({
  id: Id,
  matchId: Id,
  author: z.string().min(2).max(30),
  mood: z.enum(['furious', 'resigned', 'hopeful', 'joking']),
  text: z.string().min(1).max(200),
});

export const SeasonSchema = z
  .strictObject({
    league: z.string().min(2).max(60),
    season: z.string().min(4).max(9),
    focusTeamId: Id,
    relegationSpots: z.number().int().min(1).max(5),
    updatedAt: z.iso.datetime({ offset: true }),
    teams: z.array(TeamSchema).min(4).max(24),
    matches: z.array(MatchSchema).max(600),
    reactions: z.array(ReactionSchema).max(500),
  })
  .superRefine((season, ctx) => {
    // Cross-field rules: every reference must point to a known team / match
    const teamIds = new Set(season.teams.map((t) => t.id));
    const matchIds = new Set(season.matches.map((m) => m.id));
    if (!teamIds.has(season.focusTeamId)) {
      ctx.addIssue({ code: 'custom', path: ['focusTeamId'], message: 'unknown team' });
    }
    if (season.relegationSpots >= season.teams.length) {
      ctx.addIssue({ code: 'custom', path: ['relegationSpots'], message: 'must be smaller than the number of teams' });
    }
    season.matches.forEach((m, i) => {
      if (!teamIds.has(m.home) || !teamIds.has(m.away)) {
        ctx.addIssue({ code: 'custom', path: ['matches', i], message: 'unknown team' });
      }
      if (m.home === m.away) {
        ctx.addIssue({ code: 'custom', path: ['matches', i], message: 'a team cannot play itself' });
      }
    });
    season.reactions.forEach((r, i) => {
      if (!matchIds.has(r.matchId)) {
        ctx.addIssue({ code: 'custom', path: ['reactions', i, 'matchId'], message: 'unknown match' });
      }
    });
  });

export type Team = z.infer<typeof TeamSchema>;
export type Match = z.infer<typeof MatchSchema>;
export type PlayedMatch = Extract<Match, { status: 'played' }>;
export type Reaction = z.infer<typeof ReactionSchema>;
export type Season = z.infer<typeof SeasonSchema>;