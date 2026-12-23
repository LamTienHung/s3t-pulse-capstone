import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { verifyFirebaseToken } from '../middleware/auth';
import { CreatePostSchema } from '../schemas/post';
import { Post } from '../models/Post';
import { publishPost, type PostEvent } from '../lib/realtime';

export const postsRouter = Router();

const ListQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

// Shape of a stored post as read from Mongo (lean or hydrated)
interface StoredPost {
  _id: { toString(): string };
  authorUid: string;
  username: string;
  caption: string;
  mediaUrl: string;
  createdAt: Date;
  clientRequestId?: string | null;
}

// One wire format for REST responses and Pusher events: string _id, ISO date, no internals
function toPostEvent(doc: StoredPost): PostEvent {
  return {
    _id: doc._id.toString(),
    authorUid: doc.authorUid,
    username: doc.username,
    caption: doc.caption,
    mediaUrl: doc.mediaUrl,
    createdAt: doc.createdAt.toISOString(),
    ...(doc.clientRequestId ? { clientRequestId: doc.clientRequestId } : {}),
  };
}

// MongoDB duplicate-key error (unique index hit by a concurrent retry)
function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}

// GET /api/v2/posts — public feed, newest first, served by the { createdAt: -1 } index
postsRouter.get('/', async (req: Request, res: Response) => {
  const { limit } = ListQuerySchema.parse(req.query);
  const posts = await Post.find().sort({ createdAt: -1 }).limit(limit).lean<StoredPost[]>();
  res.json(posts.map(toPostEvent));
});

// POST /api/v2/posts — step 3 of the direct-upload flow: persist metadata, then broadcast the delta.
// Idempotent: the same (author, clientRequestId) never creates a second post.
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

  const payload = toPostEvent(created);
  await publishPost(payload); // best-effort, never throws
  res.status(201).json(payload);
});