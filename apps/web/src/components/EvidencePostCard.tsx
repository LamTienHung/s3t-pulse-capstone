import { useId, useState } from 'react';
import type { FeedItem } from '../features/feed/feedReducer';

interface EvidencePostCardProps {
  item: FeedItem;
  onRetry: (clientRequestId: string) => void;
  onDismiss: (clientRequestId: string) => void;
}

// Accessible evidence card: real <button>s with constant names that start with the visible label
// (WCAG 2.5.3), toggle state only via aria-pressed, upload state via <progress> and role="alert".
export function EvidencePostCard({ item, onRetry, onDismiss }: EvidencePostCardProps) {
  const { post, status, progress, error } = item;
  const progressLabelId = useId();

  const [liked, setLiked] = useState(false);
  const [verified, setVerified] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(post.mediaUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false); // clipboard blocked: fail silently, no crash
    }
  };

  const requestId = post.clientRequestId;

  return (
    <article className={`post-card post-card--${status}`} aria-busy={status === 'pending'}>
      <header>
        <h3>{post.username}</h3>
        <time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleString()}</time>
      </header>

      <img src={post.mediaUrl} alt={post.caption} loading="lazy" />
      <p>{post.caption}</p>

      {status === 'pending' && (
        <div className="upload-status">
          <span id={progressLabelId}>Uploading evidence… {progress}%</span>
          <progress aria-labelledby={progressLabelId} max={100} value={progress} />
        </div>
      )}

      {status === 'failed' && requestId && (
        <div className="upload-status">
          <p role="alert" className="error">
            {error ?? 'Upload failed'}
          </p>
          <div className="post-actions">
            <button type="button" onClick={() => onRetry(requestId)}>
              Retry upload
            </button>
            <button type="button" onClick={() => onDismiss(requestId)}>
              Discard
            </button>
          </div>
        </div>
      )}

      {status === 'confirmed' && (
        <div className="post-actions">
          <button
            type="button"
            aria-pressed={liked}
            aria-label={`Like post by ${post.username}`}
            onClick={() => setLiked((v) => !v)}
          >
            <span aria-hidden="true">{liked ? '♥' : '♡'}</span> Like
          </button>

          <button
            type="button"
            aria-pressed={verified}
            aria-label={`Verify evidence by ${post.username}`}
            onClick={() => setVerified((v) => !v)}
          >
            <span aria-hidden="true">{verified ? '✔' : '○'}</span> Verify
          </button>

          <button type="button" aria-label={`Share evidence by ${post.username}`} onClick={() => void handleShare()}>
            Share
          </button>
          {/* Copy feedback is announced politely instead of renaming the button */}
          <span className="sr-status" role="status" aria-live="polite">
            {copied ? 'Link copied' : ''}
          </span>
        </div>
      )}
    </article>
  );
}