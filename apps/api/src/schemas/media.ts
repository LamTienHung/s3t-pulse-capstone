import { z } from 'zod';

// Single source of truth for upload policy (used by Zod, Multer and magic-byte checks)
export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

// Reels (Track A): short vertical clips, uploaded straight to Cloudinary
export const ALLOWED_VIDEO_MIME = ['video/mp4', 'video/webm', 'video/quicktime'] as const;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB (Cloudinary free plan allows 100 MB per video)
export const MAX_REEL_SECONDS = 60;

// POST /api/v2/media/sign body
export const SignRequestSchema = z.strictObject({
  mimeType: z.enum(ALLOWED_MIME, {
    message: 'mimeType must be image/jpeg, image/png or image/webp',
  }),
  size: z
    .number()
    .int()
    .positive('size must be greater than 0')
    .max(MAX_UPLOAD_BYTES, 'File exceeds the 5MB limit'),
});

// POST /api/v2/media/sign-video body
export const SignVideoRequestSchema = z.strictObject({
  mimeType: z.enum(ALLOWED_VIDEO_MIME, {
    message: 'mimeType must be video/mp4, video/webm or video/quicktime',
  }),
  size: z
    .number()
    .int()
    .positive('size must be greater than 0')
    .max(MAX_VIDEO_BYTES, 'Video exceeds the 50MB limit'),
});

export type SignRequest = z.infer<typeof SignRequestSchema>;
export type SignVideoRequest = z.infer<typeof SignVideoRequestSchema>;