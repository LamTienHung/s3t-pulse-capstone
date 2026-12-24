import { useId, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { ALLOWED_VIDEO_TYPES, MAX_REEL_SECONDS, ReelInputSchema, type Reel } from '../../schemas/reel';
import { useReelUpload } from './useReelUpload';

interface ReelUploadFormProps {
  user: User;
  onPublished: (reel: Reel) => void;
}

// Reel submission: validates type / size in the browser, then uploads straight to Cloudinary
// with a real progress bar. The api re-checks everything, including the length (≤ 60 s).
export function ReelUploadForm({ user, onPublished }: ReelUploadFormProps) {
  const titleId = useId();
  const captionId = useId();
  const videoId = useId();
  const progressId = useId();
  const [error, setError] = useState<string | null>(null);
  const { state, upload, cancel } = useReelUpload(user, onPublished);
  const busy = state.phase === 'uploading' || state.phase === 'publishing';

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const parsed = ReelInputSchema.safeParse({ caption: data.get('caption'), video: data.get('video') });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }
    setError(null);
    void upload(parsed.data.caption, parsed.data.video).then(() => form.reset());
  };

  const message = error ?? (state.phase === 'failed' ? state.error : null);

  return (
    <form className="post-form reel-form" onSubmit={handleSubmit} aria-labelledby={titleId} aria-busy={busy} noValidate>
      <h2 id={titleId}>Share a reel</h2>

      <div className="field">
        <label htmlFor={captionId}>Caption</label>
        <input id={captionId} name="caption" type="text" maxLength={300} required disabled={busy} />
      </div>

      <div className="field">
        <label htmlFor={videoId}>Video (MP4, WebM or MOV, max 50MB, up to {MAX_REEL_SECONDS} seconds)</label>
        <input id={videoId} name="video" type="file" accept={ALLOWED_VIDEO_TYPES.join(',')} required disabled={busy} />
      </div>

      {state.phase === 'uploading' && (
        <div className="upload-status">
          <span id={progressId}>Uploading video… {state.progress}%</span>
          <progress max={100} value={state.progress} aria-labelledby={progressId} />
        </div>
      )}
      <p className="live-status" role="status">
        {state.phase === 'publishing' ? 'Checking the video and publishing…' : state.phase === 'done' ? 'Reel published.' : ''}
      </p>

      {message && (
        <p role="alert" className="error">
          {message}
        </p>
      )}

      <div className="actions">
        {busy && (
          <button type="button" onClick={cancel}>
            Cancel upload
          </button>
        )}
        <button type="submit" disabled={busy}>
          Publish reel
        </button>
      </div>
    </form>
  );
}