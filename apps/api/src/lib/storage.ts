import { randomUUID } from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env';

const ALLOWED_FORMATS = 'jpg,png,webp';
// Cloudinary accepts a signature for 1 hour; this window is fixed by the provider
export const SIGNATURE_TTL_SECONDS = 3600;

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

// Step 1 of the direct-upload flow: sign the exact upload parameters.
// Server-chosen destination s3t-pulse/posts/<uid> + random one-time public_id.
// The client must send these fields unchanged, otherwise Cloudinary rejects the upload.
export function createSignedUpload(uid: string) {
  const timestamp = Math.round(Date.now() / 1000);

  const paramsToSign = {
    timestamp,
    folder: `s3t-pulse/posts/${uid}`,
    public_id: randomUUID(),
    allowed_formats: ALLOWED_FORMATS,
  };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, env.CLOUDINARY_API_SECRET);

  return {
    uploadUrl: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`,
    fields: {
      api_key: env.CLOUDINARY_API_KEY, // public identifier, safe to expose
      ...paramsToSign,
      signature,
    },
    expiresIn: SIGNATURE_TTL_SECONDS,
  };
}
