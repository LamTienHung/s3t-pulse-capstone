import { z } from 'zod';
import type { User } from 'firebase/auth';
import { getDossier, listDossiers } from '../features/dossier/dossierApi';
import { getPetitionCount, signPetition } from '../features/dossier/petitionApi';
import { computeStandings, latestPlayedRound } from '../features/streak/computeStandings';
import { computeStreak } from '../features/streak/computeStreak';
import { describeResult } from '../features/streak/format';
import { loadSeason } from '../features/streak/loadSeason';
import type { ConsentRequest } from './consent';
import type { ModelContextTool, ToolAnnotations } from './modelContext';

// Everything a tool may touch is injected, so tests run the real tool code with fakes
export interface ToolDeps {
  navigate: (path: string) => void;
  getUser: () => User | null;
  requestUserInteraction: (req: Omit<ConsentRequest, 'id'>, signal?: AbortSignal) => Promise<boolean>;
}

interface ToolDef<S extends z.ZodType> {
  name: string;
  title: string;
  description: string;
  input: S;
  annotations: ToolAnnotations;
  run: (input: z.output<S>, signal?: AbortSignal) => Promise<unknown>;
}

const DossierId = z.string().regex(/^[0-9a-f]{24}$/, 'dossierId must be a 24-character MongoDB id');
const clip = (text: string, max = 280) => (text.length > max ? `${text.slice(0, max)}…` : text);

// The browser does NOT validate arguments against inputSchema, so every call is parsed with Zod here.
// Invalid input never reaches the api (an unvalidated mutating agent write costs -20 points).
function defineTool<S extends z.ZodType>(def: ToolDef<S>): ModelContextTool {
  return {
    name: def.name,
    title: def.title,
    description: def.description,
    inputSchema: z.toJSONSchema(def.input, { io: 'input' }) as Record<string, unknown>,
    annotations: def.annotations,
    async execute(raw, options) {
      const parsed = def.input.safeParse(raw ?? {});
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        throw new Error(`Invalid input for ${def.name}: ${issue?.path.join('.') || 'input'} ${issue?.message ?? ''}`.trim());
      }
      return def.run(parsed.data, options?.signal);
    },
  };
}

export const PAGES = ['home', 'feed', 'reels', 'dossiers', 'streak', 'dossier'] as const;
const PAGE_PATHS: Record<Exclude<(typeof PAGES)[number], 'dossier'>, string> = {
  home: '/',
  feed: '/feed',
  reels: '/reels',
  dossiers: '/dossiers',
  streak: '/streak',
};

export function createTools(deps: ToolDeps): ModelContextTool[] {
  return [
    defineTool({
      name: 'list_dossiers',
      title: 'List evidence dossiers',
      description: 'Lists evidence dossiers, most recently changed first. Optionally filter by status.',
      input: z.strictObject({
        status: z.enum(['all', 'draft', 'open', 'closed']).default('all'),
        limit: z.number().int().min(1).max(20).default(10),
      }),
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      async run({ status, limit }, signal) {
        const dossiers = await listDossiers(status, signal);
        return {
          dossiers: dossiers.slice(0, limit).map((d) => ({
            id: d._id,
            title: d.title,
            status: d.status,
            evidenceCount: d.evidencePostIds.length,
            updatedAt: d.updatedAt,
            path: `/dossier/${d._id}`,
          })),
        };
      },
    }),

    defineTool({
      name: 'get_dossier',
      title: 'Read one dossier',
      description: 'Returns one dossier: title, status, summary, evidence count and its live petition signature count.',
      input: z.strictObject({ dossierId: DossierId }),
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      async run({ dossierId }, signal) {
        const [d, petition] = await Promise.all([getDossier(dossierId, signal), getPetitionCount(dossierId, signal)]);
        return {
          id: d._id,
          title: d.title,
          status: d.status,
          summary: clip(d.summary),
          ownerName: d.ownerName,
          evidenceCount: d.evidencePostIds.length,
          signatureCount: petition.signatureCount,
          canBeSigned: d.status === 'open',
          path: `/dossier/${d._id}`,
        };
      },
    }),

    defineTool({
      name: 'get_streak_summary',
      title: 'Man Dan FC crisis summary',
      description: "Returns Man Dan FC's current and longest losing streak, league position and points from safety.",
      input: z.strictObject({}),
      annotations: { readOnlyHint: true },
      async run(_input, signal) {
        const season = await loadSeason(signal);
        const team = season.teams.find((t) => t.id === season.focusTeamId);
        const streak = computeStreak(season.matches, season.focusTeamId);
        const round = latestPlayedRound(season.matches);
        const { focus } = computeStandings(season.teams, season.matches, {
          upToRound: round,
          relegationSpots: season.relegationSpots,
          focusTeamId: season.focusTeamId,
        });
        const opponent = streak.last ? season.teams.find((t) => t.id === streak.last?.opponentId) : undefined;
        return {
          league: `${season.league} ${season.season}`,
          team: team?.name ?? season.focusTeamId,
          round,
          currentLosingStreak: streak.current,
          longestLosingStreak: streak.longest,
          position: focus?.row.position ?? null,
          fromBottom: focus?.fromBottom ?? null,
          inRelegationZone: focus?.row.inRelegationZone ?? false,
          pointsFromSafety: focus?.pointsFromSafety ?? 0,
          lastResult: streak.last && opponent ? describeResult(streak.last, opponent.name) : null,
        };
      },
    }),

    defineTool({
      name: 'open_page',
      title: 'Open a page',
      description: 'Navigates the app to a page. Use page "dossier" together with dossierId to open one dossier.',
      input: z
        .strictObject({ page: z.enum(PAGES), dossierId: DossierId.optional() })
        .refine((v) => v.page !== 'dossier' || v.dossierId !== undefined, { message: 'dossierId is required for page "dossier"', path: ['dossierId'] }),
      annotations: { readOnlyHint: false },
      async run({ page, dossierId }) {
        const path = page === 'dossier' ? `/dossier/${dossierId ?? ''}` : PAGE_PATHS[page];
        deps.navigate(path);
        return { opened: path };
      },
    }),

    defineTool({
      name: 'sign_petition',
      title: 'Sign a dossier petition',
      description:
        'Signs the petition of an OPEN dossier as the signed-in user (once per person). ' +
        'The user must be signed in and is asked to approve in a dialog; a denial is final for this call.',
      input: z.strictObject({ dossierId: DossierId }),
      annotations: { readOnlyHint: false, consequentialHint: true },
      async run({ dossierId }, signal) {
        const user = deps.getUser();
        if (!user) throw new Error('The user is not signed in. Ask them to sign in first; never ask for their password.');

        const dossier = await getDossier(dossierId, signal);
        if (dossier.status !== 'open') throw new Error(`Dossier "${dossier.title}" is ${dossier.status}; only open dossiers can be signed.`);

        const who = user.displayName ?? user.email ?? 'you';
        const allowed = await deps.requestUserInteraction(
          {
            title: 'Sign this petition?',
            message: `An AI agent wants to sign the petition for "${clip(dossier.title, 120)}" as ${who}. Signatures cannot be withdrawn.`,
            confirmLabel: 'Allow and sign',
          },
          signal,
        );
        if (!allowed) return { signed: false, reason: 'The user denied this request.' };

        const result = await signPetition(await user.getIdToken(), dossierId);
        return { signed: true, signatureCount: result.signatureCount };
      },
    }),
  ];
}