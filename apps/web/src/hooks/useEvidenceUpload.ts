import { useCallback, useEffect, useRef, type Dispatch } from 'react';
import type { User } from 'firebase/auth';
import { apiFetch } from '../lib/http';
import { uploadToCloudinary } from '../lib/uploadToCloudinary';
import { PostSchema, SignResponseSchema } from '../schemas/post';
import type { FeedAction } from '../features/feed/feedReducer';

// Everything needed to (re)run one submit attempt
interface UploadJob {
  caption: string;
  file: File;
  previewUrl: string; // local blob: URL shown on the optimistic card
  mediaUrl: string | null; // set once Cloudinary succeeded, so a retry skips the re-upload
  controller: AbortController;
}

const isAbort = (err: unknown) => err instanceof DOMException && err.name === 'AbortError';

// 3-step signed direct upload with optimistic UI:
// sign (api) → upload with progress (Cloudinary) → commit metadata (api, idempotent by clientRequestId)
export function useEvidenceUpload(user: User | null, dispatch: Dispatch<FeedAction>) {
  const jobs = useRef(new Map<string, UploadJob>());

  const run = useCallback(
    async (clientRequestId: string) => {
      const job = jobs.current.get(clientRequestId);
      if (!job || !user) return;
      const { signal } = job.controller;

      try {
        const token = await user.getIdToken();

        if (!job.mediaUrl) {
          const sign = await apiFetch('/api/v2/media/sign', SignResponseSchema, {
            method: 'POST',
            token,
            json: { mimeType: job.file.type, size: job.file.size },
            signal,
          });
          const uploaded = await uploadToCloudinary(
            job.file,
            sign,
            (progress) => dispatch({ type: 'progressed', clientRequestId, progress }),
            signal,
          );
          job.mediaUrl = uploaded.secure_url;
        }

        const post = await apiFetch('/api/v2/posts', PostSchema, {
          method: 'POST',
          token,
          json: { caption: job.caption, mediaUrl: job.mediaUrl, clientRequestId },
          signal,
        });

        dispatch({ type: 'confirmed', post });
        URL.revokeObjectURL(job.previewUrl);
        jobs.current.delete(clientRequestId);
      } catch (err) {
        if (isAbort(err)) return; // dismissed or unmounted: nothing to show
        dispatch({
          type: 'failed',
          clientRequestId,
          error: err instanceof Error ? err.message : 'Upload failed, please retry',
        });
      }
    },
    [user, dispatch],
  );

  // Shows the card immediately, then runs the network steps in the background
  const submit = useCallback(
    (caption: string, file: File) => {
      if (!user) return;
      const clientRequestId = crypto.randomUUID();
      const previewUrl = URL.createObjectURL(file);
      jobs.current.set(clientRequestId, {
        caption,
        file,
        previewUrl,
        mediaUrl: null,
        controller: new AbortController(),
      });

      dispatch({
        type: 'optimisticAdded',
        post: {
          _id: `pending-${clientRequestId}`,
          authorUid: user.uid,
          username: user.displayName ?? user.email ?? 'anonymous',
          caption,
          mediaUrl: previewUrl,
          createdAt: new Date().toISOString(),
          clientRequestId,
        },
      });
      void run(clientRequestId);
    },
    [user, dispatch, run],
  );

  // Same clientRequestId → the api can never store the post twice
  const retry = useCallback(
    (clientRequestId: string) => {
      const job = jobs.current.get(clientRequestId);
      if (!job) return;
      job.controller = new AbortController();
      dispatch({ type: 'retried', clientRequestId });
      void run(clientRequestId);
    },
    [dispatch, run],
  );

  // Rollback: abort the network work, drop the card, free the preview
  const dismiss = useCallback(
    (clientRequestId: string) => {
      const job = jobs.current.get(clientRequestId);
      if (job) {
        job.controller.abort();
        URL.revokeObjectURL(job.previewUrl);
        jobs.current.delete(clientRequestId);
      }
      dispatch({ type: 'dismissed', clientRequestId });
    },
    [dispatch],
  );

  // Unmount: stop every upload and release every preview URL
  useEffect(() => {
    const active = jobs.current;
    return () => {
      for (const job of active.values()) {
        job.controller.abort();
        URL.revokeObjectURL(job.previewUrl);
      }
      active.clear();
    };
  }, []);

  return { submit, retry, dismiss };
}