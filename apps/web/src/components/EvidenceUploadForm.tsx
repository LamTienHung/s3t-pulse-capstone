import { useId, useState, type FormEvent } from 'react';
import { ALLOWED_IMAGE_TYPES, PostInputSchema } from '../schemas/post';

interface EvidenceUploadFormProps {
  onSubmit: (caption: string, file: File) => void;
}

// Evidence submission form: uncontrolled inputs read once through native FormData.
// It only validates and hands over; upload progress is shown on the optimistic card.
export function EvidenceUploadForm({ onSubmit }: EvidenceUploadFormProps) {
  const titleId = useId();
  const captionId = useId();
  const imageId = useId();
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const formData = new FormData(form);

    // Validate before anything is sent (same 5MB / MIME policy as the api)
    const parsed = PostInputSchema.safeParse({
      caption: formData.get('caption'),
      image: formData.get('image'),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }

    setError(null);
    onSubmit(parsed.data.caption, parsed.data.image);
    form.reset(); // ready for the next post while this one uploads
  };

  return (
    <form className="post-form" onSubmit={handleSubmit} aria-labelledby={titleId} noValidate>
      <h2 id={titleId}>Submit evidence</h2>

      <div className="field">
        <label htmlFor={captionId}>Caption</label>
        <textarea id={captionId} name="caption" rows={3} maxLength={500} required />
      </div>

      <div className="field">
        <label htmlFor={imageId}>Image (JPEG, PNG or WebP, max 5MB)</label>
        <input id={imageId} name="image" type="file" accept={ALLOWED_IMAGE_TYPES.join(',')} required />
      </div>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="actions">
        <button type="submit">Post evidence</button>
      </div>
    </form>
  );
}