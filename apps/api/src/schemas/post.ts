import { z } from 'zod';
import { env } from '../config/env';

// Only images delivered from this project's Cloudinary account are accepted
const CDN_PREFIX = `https://res.cloudinary.com/${env.CLOUDINARY_CLOUD_NAME}/image/upload/`;

// POST /api/v2/posts body — sent by the client AFTER a successful Cloudinary upload.
// authorUid / username are NOT accepted here: they come from the verified token.
export const CreatePostSchema = z.strictObject({
  caption: z
    .string()
    .trim()
    .min(1, 'Caption is required')
    .max(500, 'Caption must be at most 500 characters'),
  mediaUrl: z
    .url('mediaUrl must be a valid URL')
    .refine((url) => url.startsWith(CDN_PREFIX), {
      message: 'mediaUrl must point to the project Cloudinary account',
    }),
  clientRequestId: z.uuid('clientRequestId must be a UUID').optional(),
});

export type CreatePostInput = z.infer<typeof CreatePostSchema>;