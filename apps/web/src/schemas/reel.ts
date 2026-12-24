import { z } from 'zod';

// Wire format shared by GET /api/v2/reels, POST /api/v2/reels and the Pusher 'reels/inserted' event
export const ReelSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string(),
  caption: z.string(),
  videoUrl: z.url(),
  posterUrl: z.url(),
  durationSec: z.number().nonnegative(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  clientRequestId: z.uuid().optional(),
});
export type Reel = z.infer<typeof ReelSchema>;

export const ReelListSchema = z.array(ReelSchema);

// Client-side upload policy (mirrors apps/api/src/schemas/media.ts; the api re-checks everything)
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MAX_REEL_SECONDS = 60;
export const ALLOWED_VIDEO_TYPES: readonly string[] = ['video/mp4', 'video/webm', 'video/quicktime'];

export const ReelInputSchema = z.object({
  caption: z.string().trim().min(1, 'Caption is required').max(300, 'Caption must be at most 300 characters'),
  video: z
    .instanceof(File, { message: 'Please choose a video' })
    .refine((f) => f.size > 0, 'Please choose a video')
    .refine((f) => f.size <= MAX_VIDEO_BYTES, 'Video must be 50MB or smaller')
    .refine((f) => ALLOWED_VIDEO_TYPES.includes(f.type), 'Only MP4, WebM or MOV videos'),
});
export type ReelInput = z.infer<typeof ReelInputSchema>;