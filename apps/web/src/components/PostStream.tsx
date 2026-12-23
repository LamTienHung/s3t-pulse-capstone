import type { FeedItem } from '../features/feed/feedReducer';
import { EvidencePostCard } from './EvidencePostCard';

interface PostStreamProps {
  items: FeedItem[];
  loaded: boolean;
  onRetry: (clientRequestId: string) => void;
  onDismiss: (clientRequestId: string) => void;
}

// Post stream with stable, unique keys (server _id, or pending-<clientRequestId> while uploading)
export function PostStream({ items, loaded, onRetry, onDismiss }: PostStreamProps) {
  if (!loaded && items.length === 0) {
    return (
      <p className="hint" aria-live="polite">
        Loading evidence…
      </p>
    );
  }
  if (items.length === 0) {
    return <p className="hint">No evidence submitted yet.</p>;
  }

  return (
    <section aria-label="Evidence feed" className="feed">
      {items.map((item) => (
        <EvidencePostCard key={item.post._id} item={item} onRetry={onRetry} onDismiss={onDismiss} />
      ))}
    </section>
  );
}