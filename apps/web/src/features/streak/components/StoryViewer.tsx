import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { Reaction } from '../../../schemas/season';

export interface FanStory {
  matchId: string;
  title: string; // "Round 13 · lost 1–2 at home to Linh Trung United"
  reactions: Reaction[];
}

const MOOD_LABEL: Record<Reaction['mood'], string> = {
  furious: 'Furious',
  resigned: 'Resigned',
  hopeful: 'Hopeful',
  joking: 'Joking',
};

interface StoryViewerProps {
  story: FanStory;
  onClose: () => void;
}

// Native modal <dialog>: focus trap and Esc for free. No auto-advance (WCAG 2.2.2); ←/→ and buttons move.
export function StoryViewer({ story, onClose }: StoryViewerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [index, setIndex] = useState(0);

  // Mounted only while a story is open (parent renders it conditionally)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const total = story.reactions.length;
  const current = story.reactions[Math.min(index, total - 1)];
  const go = (delta: number) => setIndex((i) => Math.max(0, Math.min(total - 1, i + delta)));

  const handleKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    if (e.key === 'ArrowRight') go(1);
    if (e.key === 'ArrowLeft') go(-1);
  };

  return (
    <dialog ref={dialogRef} className="fan-story-viewer" aria-labelledby={titleId} onClose={onClose} onKeyDown={handleKeyDown}>
      <h2 id={titleId}>Fan reactions: {story.title}</h2>

      {current && (
        <figure className={`reaction reaction--${current.mood}`}>
          <blockquote>
            <p>{current.text}</p>
          </blockquote>
          <figcaption>
            {current.author} · <span className="reaction__mood">{MOOD_LABEL[current.mood]}</span>
          </figcaption>
        </figure>
      )}

      <p className="fan-story-viewer__count" aria-live="polite">
        Reaction {Math.min(index, total - 1) + 1} of {total}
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