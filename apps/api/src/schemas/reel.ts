import { z } from 'zod';

// POST /api/v2/reels body — sent AFTER the browser uploaded the clip to Cloudinary.
// Only the public_id is sent: url, duration and size are read from Cloudinary by the api.
export const CreateReelSchema = z.strictObject({
  publicId: z
    .string()
    .regex(/^s3t-pulse\/reels\/[A-Za-z0-9_-]+\/[0-9a-f-]{36}$/, 'publicId must be a reel upload of this project'),
  caption: z.string().trim().min(1, 'Caption is required').max(300, 'Caption must be at most 300 characters'),
  clientRequestId: z.uuid('clientRequestId must be a UUID').optional(),
});

export type CreateReelInput = z.infer<typeof CreateReelSchema>;