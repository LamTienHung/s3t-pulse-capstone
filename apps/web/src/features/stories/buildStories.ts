import type { Post } from '../../schemas/post';

export const STORY_WINDOW_MS = 24 * 60 * 60 * 1000;

// One bubble in the stories strip: an author's posts from the last 24 hours
export interface Story {
  authorUid: string;
  username: string;
  posts: Post[]; // oldest → newest, the order a viewer plays them
  latestAt: string;
}

// Derives stories from confirmed posts: keep the last 24h, group by author,
// most recently active author first. Pure: `now` is passed in for testability.
export function buildStories(posts: Post[], now: number, windowMs = STORY_WINDOW_MS): Story[] {
  const byAuthor = new Map<string, Post[]>();

  for (const post of posts) {
    const age = now - Date.parse(post.createdAt);
    if (age < 0 || age > windowMs) continue;
    const list = byAuthor.get(post.authorUid) ?? [];
    list.push(post);
    byAuthor.set(post.authorUid, list);
  }

  const stories: Story[] = [];
  for (const [authorUid, list] of byAuthor) {
    const sorted = [...list].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const latest = sorted[sorted.length - 1];
    if (!latest) continue;
    stories.push({ authorUid, username: latest.username, posts: sorted, latestAt: latest.createdAt });
  }

  return stories.sort((a, b) => Date.parse(b.latestAt) - Date.parse(a.latestAt));
}