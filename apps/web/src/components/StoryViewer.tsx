import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Story } from '../features/stories/buildStories';

interface StoryViewerProps {
  story: Story;
  onClose: () => void;
}

// Native modal <dialog>: focus trap and Esc for free. No auto-advance, so users control
// the pace (WCAG 2.2.2); ←/→ keys and buttons move between posts.
export function StoryViewer({ story, onClose }: StoryViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [index, setIndex] = useState(0);

  // Mounted only while a story is open (parent renders it conditionally)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const total = story.posts.length;
  const current = story.posts[Math.min(index, total - 1)];
  const go = (delta: number) => setIndex((i) => Math.max(0, Math.min(total - 1, i + delta)));

  const handleKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  };

  return (
    <dialog
      ref={dialogRef}
      className="story-viewer"
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={handleKeyDown}
    >
      <h2 id={titleId}>Story by {story.username}</h2>

      {current && (
        <figure>
          <img src={current.mediaUrl} alt={current.caption} />
          <figcaption>
            <p>{current.caption}</p>
            <time dateTime={current.createdAt}>{new Date(current.createdAt).toLocaleString()}</time>
          </figcaption>
        </figure>
      )}

      <p className="story-viewer__count" aria-live="polite">
        Post {Math.min(index, total - 1) + 1} of {total}
      </p>

      <div className="actions">
        <button type="button" onClick={() => go(-1)} disabled={index === 0}>
          Previous
        </button>
        <button type="button" onClick={() => go(1)} disabled={index >= total - 1}>
          Next
        </button>
        <button type="button" onClick={() => dialogRef.current?.close()}>
          Close
        </button>
      </div>
    </dialog>
  );
}