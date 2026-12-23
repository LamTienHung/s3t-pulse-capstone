import { ZodError } from 'zod';
import { apiFetch, HttpError } from '../../lib/http';
import { SeasonSchema, type Season } from '../../schemas/season';

// The season the tracker follows (seeded into Mongo by apps/api/scripts/seedSeason.ts)
export const SEASON_SLUG = 's3t-league-2026';
export const SEASON_PATH = `/api/v2/streak/seasons/${SEASON_SLUG}`;

export class SeasonLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SeasonLoadError';
  }
}

// api → res.ok → Zod: the UI only ever sees a validated Season.
// no-cache: revalidate on every poll so new results appear without a reload.
export async function loadSeason(signal?: AbortSignal): Promise<Season> {
  try {
    return await apiFetch(SEASON_PATH, SeasonSchema, { signal, cache: 'no-cache' });
  } catch (err) {
    if (err instanceof HttpError) throw new SeasonLoadError(`Season data request failed (HTTP ${err.status})`);
    if (err instanceof ZodError) throw new SeasonLoadError(`Season data is invalid: ${err.issues[0]?.message ?? 'unknown issue'}`);
    throw err; // network failure or abort: handled by the caller
  }
}