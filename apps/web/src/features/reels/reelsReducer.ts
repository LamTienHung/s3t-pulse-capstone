import type { Reel } from '../../schemas/reel';

export interface ReelsState {
  reels: Reel[];
  loaded: boolean;
}

export type ReelsAction =
  | { type: 'loaded'; reels: Reel[] } // initial GET /api/v2/reels
  | { type: 'inserted'; reel: Reel }; // POST response or Pusher delta, whichever arrives first

export const initialReelsState: ReelsState = { reels: [], loaded: false };

const newestFirst = (a: Reel, b: Reel) => b.createdAt.localeCompare(a.createdAt);

// One card per _id, newest first. The same reel arriving twice (api response + Pusher echo,
// or a delta that raced the initial load) is merged, never duplicated.
export function reelsReducer(state: ReelsState, action: ReelsAction): ReelsState {
  switch (action.type) {
    case 'loaded': {
      const byId = new Map(state.reels.map((r) => [r._id, r])); // deltas received before the GET answered
      for (const reel of action.reels) byId.set(reel._id, reel);
      return { reels: [...byId.values()].sort(newestFirst), loaded: true };
    }
    case 'inserted': {
      if (state.reels.some((r) => r._id === action.reel._id)) return state;
      return { ...state, reels: [action.reel, ...state.reels].sort(newestFirst) };
    }
  }
}