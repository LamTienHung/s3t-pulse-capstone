import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { apiFetch } from '../../lib/http';
import { uploadToCloudinary } from '../../lib/uploadToCloudinary';
import { SignResponseSchema } from '../../schemas/post';
import { ReelSchema, type Reel } from '../../schemas/reel';

export type ReelUploadState =
  | { phase: 'idle' }
  | { phase: 'uploading'; progress: number }
  | { phase: 'publishing' }
  | { phase: 'done' }
  | { phase: 'failed'; error: string };

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

// Same 3-step signed direct upload as evidence posts, for video:
// sign-video (api) → upload with progress (Cloudinary) → publish by public_id (api checks it with Cloudinary)
export function useReelUpload(user: User | null, onPublished: (reel: Reel) => void) {
  const [state, setState] = useState<ReelUploadState>({ phase: 'idle' });
  const controller = useRef<AbortController | null>(null);

  const upload = useCallback(
    async (caption: string, file: File) => {
      if (!user) return;
      controller.current?.abort();
      const current = new AbortController();
      controller.current = current;
      const { signal } = current;
      const clientRequestId = crypto.randomUUID(); // a retry of this publish can never create a second reel

      try {
        setState({ phase: 'uploading', progress: 0 });
        const token = await user.getIdToken();
        const sign = await apiFetch('/api/v2/media/sign-video', SignResponseSchema, {
          method: 'POST',
          token,
          json: { mimeType: file.type, size: file.size },
          signal,
        });
        const uploaded = await uploadToCloudinary(file, sign, (progress) => setState({ phase: 'uploading', progress }), signal);

        setState({ phase: 'publishing' });
        const reel = await apiFetch('/api/v2/reels', ReelSchema, {
          method: 'POST',
          token,
          json: { publicId: uploaded.public_id, caption, clientRequestId },
          signal,
        });
        onPublished(reel);
        setState({ phase: 'done' });
      } catch (err) {
        if (isAbort(err)) return;
        setState({ phase: 'failed', error: err instanceof Error ? err.message : 'Upload failed, please retry' });
      }
    },
    [user, onPublished],
  );

  const cancel = useCallback(() => {
    controller.current?.abort();
    setState({ phase: 'idle' });
  }, []);

  useEffect(() => () => controller.current?.abort(), []); // stop the upload on unmount

  return { state, upload, cancel };
}