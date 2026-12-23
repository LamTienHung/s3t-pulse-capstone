import { describe, expect, it } from 'vitest';
import { buildStories, STORY_WINDOW_MS } from '../../src/features/stories/buildStories';
import type { Post } from '../../src/schemas/post';

const NOW = Date.parse('2026-12-17T12:00:00.000Z');
const hoursAgo = (h: number) => new Date(NOW - h * 3_600_000).toISOString();

const post = (id: string, authorUid: string, createdAt: string): Post => ({
  _id: id,
  authorUid,
  username: authorUid.toUpperCase(),
  caption: `caption ${id}`,
  mediaUrl: `https://res.cloudinary.com/demo/image/upload/${id}.jpg`,
  createdAt,
});

describe('buildStories', () => {
  it('keeps only posts from the last 24 hours (boundary included)', () => {
    const stories = buildStories(
      [post('a', 'u1', hoursAgo(1)), post('b', 'u1', new Date(NOW - STORY_WINDOW_MS).toISOString()), post('c', 'u1', hoursAgo(25))],
      NOW,
    );
    expect(stories[0]?.posts.map((p) => p._id)).toEqual(['b', 'a']);
  });

  it('groups by author and plays each story oldest → newest', () => {
    const stories = buildStories(
      [post('a2', 'u1', hoursAgo(1)), post('b1', 'u2', hoursAgo(3)), post('a1', 'u1', hoursAgo(5))],
      NOW,
    );
    expect(stories).toHaveLength(2);
    expect(stories.find((s) => s.authorUid === 'u1')?.posts.map((p) => p._id)).toEqual(['a1', 'a2']);
  });

  it('orders authors by most recent activity', () => {
    const stories = buildStories([post('x', 'u1', hoursAgo(6)), post('y', 'u2', hoursAgo(2))], NOW);
    expect(stories.map((s) => s.authorUid)).toEqual(['u2', 'u1']);
  });

  it('ignores posts dated in the future (clock skew) and returns [] when nothing is recent', () => {
    expect(buildStories([post('f', 'u1', hoursAgo(-1)), post('o', 'u2', hoursAgo(30))], NOW)).toEqual([]);
  });
});