import type { Post } from '../../schemas/post';

// A card in the feed: a confirmed server post, or a local optimistic one still uploading / failed
export type FeedStatus = 'confirmed' | 'pending' | 'failed';

export interface FeedItem {
  post: Post;
  status: FeedStatus;
  progress: number; // 0–100, meaningful while pending
  error: string | null; // set when failed
}

export interface FeedState {
  items: FeedItem[];
  loaded: boolean;
}

export type FeedAction =
  | { type: 'loaded'; posts: Post[] } // initial GET /api/v2/posts
  | { type: 'optimisticAdded'; post: Post } // user pressed "Post evidence"
  | { type: 'progressed'; clientRequestId: string; progress: number }
  | { type: 'confirmed'; post: Post } // POST /api/v2/posts answered
  | { type: 'remoteInserted'; post: Post } // Pusher 'inserted' delta
  | { type: 'failed'; clientRequestId: string; error: string }
  | { type: 'retried'; clientRequestId: string }
  | { type: 'dismissed'; clientRequestId: string };

export const initialFeedState: FeedState = { items: [], loaded: false };

const confirmedItem = (post: Post): FeedItem => ({ post, status: 'confirmed', progress: 100, error: null });

const isLocal = (item: FeedItem, clientRequestId: string) =>
  item.status !== 'confirmed' && item.post.clientRequestId === clientRequestId;

// Applies a server post (from the api response OR from Pusher, whichever arrives first):
// 1. it replaces the optimistic card with the same clientRequestId, in place (no duplicate card);
// 2. it is ignored if a card with the same _id is already confirmed (the second arrival);
// 3. otherwise it is a post from someone else and goes on top.
function reconcile(items: FeedItem[], post: Post): FeedItem[] {
  const { clientRequestId } = post;
  if (clientRequestId && items.some((i) => isLocal(i, clientRequestId))) {
    return items
      .filter((i) => !(i.status === 'confirmed' && i.post._id === post._id))
      .map((i) => (isLocal(i, clientRequestId) ? confirmedItem(post) : i));
  }
  if (items.some((i) => i.post._id === post._id)) return items;
  return [confirmedItem(post), ...items];
}

// Updates only the local card of one submit attempt
function updateLocal(items: FeedItem[], clientRequestId: string, patch: Partial<FeedItem>): FeedItem[] {
  return items.map((i) => (isLocal(i, clientRequestId) ? { ...i, ...patch } : i));
}

// Pure reducer: every feed change goes through here, so it is fully unit-testable
export function feedReducer(state: FeedState, action: FeedAction): FeedState {
  switch (action.type) {
    case 'loaded': {
      // Pusher deltas may arrive before the initial GET resolves: keep them, dedupe by _id
      const items = action.posts.reduce(
        (acc, post) => (acc.some((i) => i.post._id === post._id) ? acc : [...acc, confirmedItem(post)]),
        state.items,
      );
      return { items, loaded: true };
    }
    case 'optimisticAdded':
      return {
        ...state,
        items: [{ post: action.post, status: 'pending', progress: 0, error: null }, ...state.items],
      };
    case 'progressed':
      return { ...state, items: updateLocal(state.items, action.clientRequestId, { progress: action.progress }) };
    case 'confirmed':
    case 'remoteInserted':
      return { ...state, items: reconcile(state.items, action.post) };
    case 'failed':
      return {
        ...state,
        items: updateLocal(state.items, action.clientRequestId, { status: 'failed', error: action.error }),
      };
    case 'retried':
      return {
        ...state,
        items: updateLocal(state.items, action.clientRequestId, { status: 'pending', progress: 0, error: null }),
      };
    case 'dismissed':
      return { ...state, items: state.items.filter((i) => !isLocal(i, action.clientRequestId)) };
  }
}