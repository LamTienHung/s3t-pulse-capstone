import { Router, type Request, type Response } from 'express';
import { verifyFirebaseToken } from '../middleware/auth';
import { SignRequestSchema, SignVideoRequestSchema } from '../schemas/media';
import { createSignedUpload, createSignedVideoUpload } from '../lib/storage';

export const mediaRouter = Router();

// POST /api/v2/media/sign — step 1 of the direct-upload flow.
// Validates metadata, then returns signed Cloudinary fields; the file never touches this server.
mediaRouter.post('/sign', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw Object.assign(new Error('Unauthorized'), { status: 401 });

  SignRequestSchema.parse(req.body); // MIME + size gate, throws → 400 via error handler
  res.json(createSignedUpload(req.user.uid));
});

// POST /api/v2/media/sign-video — step 1 of the reel flow (video goes straight to Cloudinary)
mediaRouter.post('/sign-video', verifyFirebaseToken, async (req: Request, res: Response) => {
  if (!req.user) throw Object.assign(new Error('Unauthorized'), { status: 401 });

  SignVideoRequestSchema.parse(req.body); // MIME + size gate (≤ 50 MB)
  res.json(createSignedVideoUpload(req.user.uid));
});