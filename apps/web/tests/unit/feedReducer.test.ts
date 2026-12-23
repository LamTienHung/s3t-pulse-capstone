import { describe, expect, it } from 'vitest';
import { feedReducer, initialFeedState, type FeedState } from '../../src/features/feed/feedReducer';
import type { Post } from '../../src/schemas/post';

const REQ = '5b0c6f8e-2a3d-4c1e-9f7a-1b2c3d4e5f60';

const serverPost = (overrides: Partial<Post> = {}): Post => ({
  _id: '665f1c2ab3c4d5e6f7a8b9c0',
  authorUid: 'u1',
  username: 'Tester',
  caption: 'Round 14',
  mediaUrl: 'https://res.cloudinary.com/demo/image/upload/a.jpg',
  createdAt: '2026-12-16T08:00:00.000Z',
  ...overrides,
});

// The optimistic card the upload hook creates before any network call
const pendingPost: Post = serverPost({
  _id: `pending-${REQ}`,
  mediaUrl: 'https://localhost/preview',
  clientRequestId: REQ,
});

const withPending = (): FeedState =>
  feedReducer({ items: [], loaded: true }, { type: 'optimisticAdded', post: pendingPost });

describe('feedReducer', () => {
  it('loaded: keeps Pusher deltas that arrived first and dedupes by _id', () => {
    const early = feedReducer(initialFeedState, { type: 'remoteInserted', post: serverPost({ _id: 'b' }) });
    const state = feedReducer(early, {
      type: 'loaded',
      posts: [serverPost({ _id: 'b' }), serverPost({ _id: 'a' })],
    });
    expect(state.loaded).toBe(true);
    expect(state.items.map((i) => i.post._id)).toEqual(['b', 'a']);
  });

  it('optimisticAdded: card shows on top immediately as pending at 0%', () => {
    const state = feedReducer(
      feedReducer(initialFeedState, { type: 'loaded', posts: [serverPost({ _id: 'old' })] }),
      { type: 'optimisticAdded', post: pendingPost },
    );
    expect(state.items[0]).toMatchObject({ status: 'pending', progress: 0 });
    expect(state.items).toHaveLength(2);
  });

  it('progressed: updates only the matching pending card', () => {
    const state = feedReducer(withPending(), { type: 'progressed', clientRequestId: REQ, progress: 42 });
    expect(state.items[0]?.progress).toBe(42);
  });

  it('api response first, then Pusher echo → exactly one confirmed card', () => {
    const confirmed = serverPost({ clientRequestId: REQ });
    let state = feedReducer(withPending(), { type: 'confirmed', post: confirmed });
    state = feedReducer(state, { type: 'remoteInserted', post: confirmed });
    expect(state.items).toHaveLength(1);
    expect(state.items[0]).toMatchObject({ status: 'confirmed', post: { _id: confirmed._id } });
  });

  it('Pusher echo first, then api response → still exactly one card (race B)', () => {
    const confirmed = serverPost({ clientRequestId: REQ });
    let state = feedReducer(withPending(), { type: 'remoteInserted', post: confirmed });
    state = feedReducer(state, { type: 'confirmed', post: confirmed });
    expect(state.items).toHaveLength(1);
    expect(state.items[0]?.status).toBe('confirmed');
  });

  it('remoteInserted from another user goes on top', () => {
    const other = serverPost({ _id: 'other', authorUid: 'u2' });
    const state = feedReducer(withPending(), { type: 'remoteInserted', post: other });
    expect(state.items.map((i) => i.post._id)).toEqual(['other', `pending-${REQ}`]);
  });

  it('failed → retried → confirmed keeps a single card (no ghost)', () => {
    let state = feedReducer(withPending(), { type: 'failed', clientRequestId: REQ, error: 'HTTP 500' });
    expect(state.items[0]).toMatchObject({ status: 'failed', error: 'HTTP 500' });

    state = feedReducer(state, { type: 'retried', clientRequestId: REQ });
    expect(state.items[0]).toMatchObject({ status: 'pending', progress: 0, error: null });

    state = feedReducer(state, { type: 'confirmed', post: serverPost({ clientRequestId: REQ }) });
    expect(state.items).toHaveLength(1);
    expect(state.items[0]?.status).toBe('confirmed');
  });

  it('dismissed: rolls back the local card but never removes confirmed posts', () => {
    const base = feedReducer(withPending(), { type: 'remoteInserted', post: serverPost({ _id: 'keep' }) });
    const state = feedReducer(base, { type: 'dismissed', clientRequestId: REQ });
    expect(state.items.map((i) => i.post._id)).toEqual(['keep']);
  });
});