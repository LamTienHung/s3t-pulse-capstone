import { useId, useRef } from 'react';
import type { Story } from '../features/stories/buildStories';

interface StoriesStripProps {
  stories: Story[];
  onOpen: (authorUid: string) => void;
}

// Horizontal incident-stories carousel: a list of real buttons (Tab / Enter / Space),
// plus scroll buttons for pointer users. Motion respects prefers-reduced-motion.
export function StoriesStrip({ stories, onOpen }: StoriesStripProps) {
  const titleId = useId();
  const listRef = useRef<HTMLUListElement>(null);

  const scroll = (direction: 1 | -1) => {
    const list = listRef.current;
    if (!list) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.scrollBy({ left: direction * list.clientWidth * 0.8, behavior: reduceMotion ? 'auto' : 'smooth' });
  };

  return (
    <section className="stories" aria-labelledby={titleId}>
      <div className="stories__head">
        <h2 id={titleId}>Incident stories</h2>
        {stories.length > 0 && (
          <div className="stories__nav">
            <button type="button" onClick={() => scroll(-1)}>
              <span aria-hidden="true">‹</span> Back
            </button>
            <button type="button" onClick={() => scroll(1)}>
              More <span aria-hidden="true">›</span>
            </button>
          </div>
        )}
      </div>

      {stories.length === 0 ? (
        <p className="hint">No stories in the last 24 hours.</p>
      ) : (
        <ul ref={listRef} className="stories__list">
          {stories.map((story) => {
            const cover = story.posts[story.posts.length - 1];
            return (
              <li key={story.authorUid}>
                {/* Name starts with the visible username (WCAG 2.5.3); count is screen-reader only */}
                <button type="button" className="story-bubble" onClick={() => onOpen(story.authorUid)}>
                  {cover && <img src={cover.mediaUrl} alt="" />}
                  <span className="story-bubble__name">{story.username}</span>
                  <span className="sr-only">
                    story, {story.posts.length} {story.posts.length === 1 ? 'post' : 'posts'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}