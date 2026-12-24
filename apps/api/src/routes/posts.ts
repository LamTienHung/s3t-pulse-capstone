import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { CreatePostSchema } from '../schemas/post';
import { Post } from '../models/Post';
import { toPostEvent, type StoredPost } from '../lib/postEvent';

export const postsRouter = Router();

const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  // ?ids=a,b,c → only these posts (used by dossier pages to show their evidence)
  ids: z
    .string()
    .transform((s) => s.split(',').filter(Boolean))
    .pipe(z.array(z.string().regex(/^[0-9a-f]{24}$/, 'ids must be MongoDB ids')).max(20))
    .optional(),
});

// MongoDB duplicate-key error (unique index hit by a concurrent retry)
function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

// GET /api/v2/posts — public feed, newest first, served by the { createdAt: -1 } index (?ids= to pick posts)
postsRouter.get('/', async (req: Request, res: Response) => {
  const { limit, ids } = ListQuerySchema.parse(req.query);
  const filter = ids ? { _id: { $in: ids } } : {};
  const posts = await Post.find(filter).sort({ createdAt: -1 }).limit(limit).lean<StoredPost[]>();
  res.json(posts.map(toPostEvent));
});

// POST /api/v2/posts — step 3 of the direct-upload flow: persist the metadata.
// The live update is sent by the change stream (lib/changeStreams.ts), not by this route.
// Idempotent: the same (author, clientRequestId) never creates a second post, so never a second event.
postsRouter.post('/', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw Object.assign(new Error('Unauthorized'), { status: 401 });

  const { caption, mediaUrl, clientRequestId } = CreatePostSchema.parse(req.body); // 400 on bad input
  const authorUid = req.user.uid; // identity from the verified token, never from the body

  // Retry of a request that already succeeded → return the stored post, no new row, no new event
  if (clientRequestId) {
    const existing = await Post.findOne({ authorUid, clientRequestId }).lean<StoredPost>();
    if (existing) {
      res.status(200).json(toPostEvent(existing));
      return;
    }
  }

  let created: StoredPost;
  try {
    created = await Post.create({
      authorUid,
      username: req.user.name ?? req.user.email ?? 'anonymous',
      caption,
      mediaUrl,
      clientRequestId,
    });
  } catch (err) {
    // Two identical requests raced past findOne: the unique index lets only one win
    if (clientRequestId && isDuplicateKeyError(err)) {
      const winner = await Post.findOne({ authorUid, clientRequestId }).lean<StoredPost>();
      if (winner) {
        res.status(200).json(toPostEvent(winner));
        return;
      }
    }
    throw err;
  }

  res.status(201).json(toPostEvent(created));
});