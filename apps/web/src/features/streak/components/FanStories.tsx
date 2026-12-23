import { useId, useState } from 'react';
import { pluralize } from '../format';
import { StoryViewer, type FanStory } from './StoryViewer';

interface FanStoriesProps {
  stories: FanStory[];
}

// Post-match fan reaction stories, newest match first. Each bubble is a real button.
export function FanStories({ stories }: FanStoriesProps) {
  const titleId = useId();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = stories.find((s) => s.matchId === openId);

  return (
    <section className="card stories" aria-labelledby={titleId}>
      <h2 id={titleId}>Fan reactions</h2>
      {stories.length === 0 ? (
        <p className="hint">No fan reactions for the rounds shown yet.</p>
      ) : (
        <ul className="fan-stories__list">
          {stories.map((story) => (
            <li key={story.matchId}>
              {/* Name starts with the visible title (WCAG 2.5.3); hidden count in parentheses, so the space Chrome inserts reads naturally (F-28) */}
              <button type="button" className="fan-story" onClick={() => setOpenId(story.matchId)}>
                <span className="fan-story__title">{story.title}</span>
                <span className="sr-only">({pluralize(story.reactions.length, 'reaction')})</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {/* key: a different story always starts again at its first reaction */}
      {open && <StoryViewer key={open.matchId} story={open} onClose={() => setOpenId(null)} />}
    </section>
  );
}