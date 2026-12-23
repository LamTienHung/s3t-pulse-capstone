import { z } from 'zod';

// Single source of truth for upload policy (used by Zod, Multer and magic-byte checks)
export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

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

export type SignRequest = z.infer<typeof SignRequestSchema>;