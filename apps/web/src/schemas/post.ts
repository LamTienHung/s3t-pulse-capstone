import { z } from 'zod';

// Wire format shared by GET /api/v2/posts, POST /api/v2/posts and the Pusher 'inserted' event
export const PostSchema = z.object({
  _id: z.string().min(1),
  authorUid: z.string().min(1),
  username: z.string(),
  caption: z.string(),
  mediaUrl: z.url(),
  createdAt: z.iso.datetime(),
  clientRequestId: z.uuid().optional(),
});
export type Post = z.infer<typeof PostSchema>;

export const PostListSchema = z.array(PostSchema);

// POST /api/v2/media/sign response: Cloudinary fields signed by the server
export const SignResponseSchema = z.object({
  uploadUrl: z.url(),
  fields: z.object({
    api_key: z.string(),
    timestamp: z.number(),
    folder: z.string(),
    public_id: z.string(),
    allowed_formats: z.string(),
    signature: z.string(),
  }),
  expiresIn: z.number(),
});
export type SignResponse = z.infer<typeof SignResponseSchema>;

// Cloudinary upload response: the CDN URL (posts) and the public_id (reels are committed by id)
export const CloudinaryUploadSchema = z.object({
  secure_url: z.url(),
  public_id: z.string().min(1),
});
export type CloudinaryUpload = z.infer<typeof CloudinaryUploadSchema>;

// Client-side upload policy (mirrors apps/api/src/schemas/media.ts)
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

// Validates the upload form before anything is sent
export const PostInputSchema = z.object({
  caption: z
    .string()
    .trim()
    .min(1, 'Caption is required')
    .max(500, 'Caption must be at most 500 characters'),
  image: z
    .instanceof(File, { message: 'Please choose an image' })
    .refine((f) => f.size > 0, 'Please choose an image')
    .refine((f) => f.size <= MAX_IMAGE_BYTES, 'Image must be 5MB or smaller')
    .refine((f) => ALLOWED_IMAGE_TYPES.includes(f.type), 'Only JPEG, PNG or WebP images'),
});
export type PostInput = z.infer<typeof PostInputSchema>;