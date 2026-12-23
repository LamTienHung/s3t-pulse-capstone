import { Router, type Request, type Response } from 'express';
import { Season } from '../models/Season';
import { SeasonSchema, SeasonSlugSchema } from '../schemas/season';

export const streakRouter = Router();

interface StoredSeason {
  payload: unknown;
}

// GET /api/v2/streak/seasons/:slug — public, read-only season used by the Man Dan FC tracker
streakRouter.get('/seasons/:slug', async (req: Request, res: Response) => {
  const slug = SeasonSlugSchema.parse(req.params.slug); // bad slug → ZodError → 400

  const doc = await Season.findOne({ slug }).lean<StoredSeason>();
  if (!doc) {
    res.status(404).json({ error: `Season not found: ${slug}` });
    return;
  }

  // Never serve a stored document that breaks the contract (it would crash the client)
  const season = SeasonSchema.safeParse(doc.payload);
  if (!season.success) {
    console.error('[streak] stored season failed validation:', slug);
    res.status(500).json({ error: 'Stored season is invalid' });
    return;
  }

  // Clients poll every minute: always revalidate, never serve a stale cached copy
  res.setHeader('Cache-Control', 'no-cache');
  res.json(season.data);
});