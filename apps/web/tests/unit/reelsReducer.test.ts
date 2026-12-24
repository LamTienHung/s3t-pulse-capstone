import { describe, expect, it } from 'vitest';
import { initialReelsState, reelsReducer } from '../../src/features/reels/reelsReducer';
import type { Reel } from '../../src/schemas/reel';

const reel = (id: string, createdAt: string): Reel => ({
  _id: id,
  authorUid: 'u1',
  username: 'Tester',
  caption: `reel ${id}`,
  videoUrl: `https://res.cloudinary.com/demo/video/upload/${id}.mp4`,
  posterUrl: `https://res.cloudinary.com/demo/video/upload/${id}.jpg`,
  durationSec: 12,
  width: 720,
  height: 1280,
  createdAt,
});

const a = reel('a', '2026-12-24T01:00:00.000Z');
const b = reel('b', '2026-12-24T02:00:00.000Z');
const c = reel('c', '2026-12-24T03:00:00.000Z');

describe('reelsReducer', () => {
  it('initial load: newest first, loaded', () => {
    const state = reelsReducer(initialReelsState, { type: 'loaded', reels: [a, c, b] });
    expect(state.loaded).toBe(true);
    expect(state.reels.map((r) => r._id)).toEqual(['c', 'b', 'a']);
  });

  it('a new reel goes on top', () => {
    const state = reelsReducer(reelsReducer(initialReelsState, { type: 'loaded', reels: [a, b] }), { type: 'inserted', reel: c });
    expect(state.reels.map((r) => r._id)).toEqual(['c', 'b', 'a']);
  });

  it('the same reel twice (api response + Pusher echo) stays one card, same state object', () => {
    const once = reelsReducer(reelsReducer(initialReelsState, { type: 'loaded', reels: [a] }), { type: 'inserted', reel: b });
    const twice = reelsReducer(once, { type: 'inserted', reel: b });
    expect(twice).toBe(once);
    expect(twice.reels.filter((r) => r._id === 'b')).toHaveLength(1);
  });

  it('a delta that arrives before the initial GET is kept and merged, not duplicated', () => {
    const early = reelsReducer(initialReelsState, { type: 'inserted', reel: c });
    const loaded = reelsReducer(early, { type: 'loaded', reels: [c, a] });
    expect(loaded.reels.map((r) => r._id)).toEqual(['c', 'a']);
  });
});