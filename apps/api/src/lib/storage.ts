import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';
import { env } from '../config/env';

// Cloudinary accepts a signature for 1 hour; this window is fixed by the provider
export const SIGNATURE_TTL_SECONDS = 3600;

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

type ResourceType = 'image' | 'video';

// Signs the exact upload parameters: server-chosen folder + random one-time public_id.
// The client must send these fields unchanged, otherwise Cloudinary rejects the upload.
function signUpload(resourceType: ResourceType, folder: string, allowedFormats: string) {
  const timestamp = Math.round(Date.now() / 1000);

  const paramsToSign = {
    timestamp,
    folder,
    public_id: randomUUID(),
    allowed_formats: allowedFormats,
  };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, env.CLOUDINARY_API_SECRET);

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
    fields: {
      api_key: env.CLOUDINARY_API_KEY, // public identifier, safe to expose
      ...paramsToSign,
      signature,
    },
    expiresIn: SIGNATURE_TTL_SECONDS,
  };
}

// Step 1 of the image flow (evidence posts): s3t-pulse/posts/<uid>
export function createSignedUpload(uid: string) {
  return signUpload('image', `s3t-pulse/posts/${uid}`, 'jpg,png,webp');
}

// Step 1 of the video flow (reels): s3t-pulse/reels/<uid>
export function reelFolder(uid: string): string {
  return `s3t-pulse/reels/${uid}`;
}

export function createSignedVideoUpload(uid: string) {
  return signUpload('video', reelFolder(uid), 'mp4,webm,mov');
}

// What Cloudinary itself reports about an uploaded video (Admin API). The api trusts these
// numbers, never the duration or size a browser claims.
const VideoResourceSchema = z.object({
  public_id: z.string(),
  resource_type: z.literal('video'),
  secure_url: z.url(),
  duration: z.coerce.number().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  bytes: z.number().int().positive(),
});

export type UploadedVideo = z.infer<typeof VideoResourceSchema> & { poster_url: string };

// Cloudinary's Admin API rejects with { error: { http_code } }
function httpCode(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null || !('error' in err)) return undefined;
  const inner = err.error;
  return typeof inner === 'object' && inner !== null && 'http_code' in inner && typeof inner.http_code === 'number'
    ? inner.http_code
    : undefined;
}

// Step 3 check: the video really exists in our account. null = no such upload.
export async function getUploadedVideo(publicId: string): Promise<UploadedVideo | null> {
  let raw: unknown;
  try {
    raw = await cloudinary.api.resource(publicId, { resource_type: 'video' });
  } catch (err) {
    if (httpCode(err) === 404) return null; // unknown public_id
    throw err;
  }
  const video = VideoResourceSchema.parse(raw);
  // Poster = first frame as a JPEG, generated on the fly by Cloudinary (keeps LCP light: no video download)
  const poster_url = cloudinary.url(video.public_id, {
    resource_type: 'video',
    format: 'jpg',
    transformation: [{ start_offset: 0, width: 720, crop: 'limit', quality: 'auto' }],
    secure: true,
  });
  return { ...video, poster_url };
}