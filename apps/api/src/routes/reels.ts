import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { getUploadedVideo, reelFolder } from '../lib/storage';
import { toReelEvent, type StoredReel } from '../lib/reelEvent';
import { Reel } from '../models/Reel';
import { MAX_REEL_SECONDS } from '../schemas/media';
import { CreateReelSchema } from '../schemas/reel';

export const reelsRouter = Router();

const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(30).default(12),
});

function badRequest(message: string): Error {
  return Object.assign(new Error(message), { status: 400 });
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

// GET /api/v2/reels — public, newest first
reelsRouter.get('/', async (req: Request, res: Response) => {
  const { limit } = ListQuerySchema.parse(req.query);
  const reels = await Reel.find().sort({ createdAt: -1 }).limit(limit).lean<StoredReel[]>();
  res.json(reels.map(toReelEvent));
});

// POST /api/v2/reels — step 3 of the video flow. The browser sends only the public_id;
// the api asks Cloudinary what was really uploaded and stores those facts.
// The live update is sent by the change stream, not by this route.
reelsRouter.post('/', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw Object.assign(new Error('Unauthorized'), { status: 401 });
  const { publicId, caption, clientRequestId } = CreateReelSchema.parse(req.body);
  const authorUid = req.user.uid;

  // A user can only publish videos from their own upload folder
  if (!publicId.startsWith(`${reelFolder(authorUid)}/`)) throw badRequest('This video was not uploaded by you');

  if (clientRequestId) {
    const existing = await Reel.findOne({ authorUid, clientRequestId }).lean<StoredReel>();
    if (existing) {
      res.status(200).json(toReelEvent(existing));
      return;
    }
  }

  const video = await getUploadedVideo(publicId);
  if (!video) throw badRequest('Upload not found on Cloudinary');
  if (video.duration > MAX_REEL_SECONDS) throw badRequest(`Reels can be at most ${MAX_REEL_SECONDS} seconds long`);

  let created: StoredReel;
  try {
    created = await Reel.create({
      authorUid,
      username: req.user.name ?? req.user.email ?? 'anonymous',
      caption,
      publicId,
      videoUrl: video.secure_url,
      posterUrl: video.poster_url,
      durationSec: Math.round(video.duration * 10) / 10,
      width: video.width,
      height: video.height,
      clientRequestId,
    });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      // Same request raced, or this video was already published
      const winner = await Reel.findOne({ publicId }).lean<StoredReel>();
      if (winner && winner.authorUid === authorUid) {
        res.status(200).json(toReelEvent(winner));
        return;
      }
    }
    throw err;
  }

  res.status(201).json(toReelEvent(created));
});