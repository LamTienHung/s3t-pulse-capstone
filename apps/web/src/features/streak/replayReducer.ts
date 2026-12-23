// Matchday replay state: which round the dashboard shows, and whether auto-play is on.
// Pure reducer so every transition is unit-tested; the timer lives in useMatchdayReplay.

export interface ReplayState {
  round: number;
  lastRound: number;
  playing: boolean;
}

export type ReplayAction =
  | { type: 'goTo'; round: number }
  | { type: 'step'; delta: 1 | -1 }
  | { type: 'tick' }
  | { type: 'togglePlay' }
  | { type: 'sync'; lastRound: number };

const clamp = (round: number, lastRound: number) => Math.min(Math.max(round, 1), Math.max(lastRound, 1));

export function initReplay(lastRound: number): ReplayState {
  return { round: Math.max(lastRound, 1), lastRound, playing: false }; // opens on the live round, never auto-plays
}

export function replayReducer(state: ReplayState, action: ReplayAction): ReplayState {
  switch (action.type) {
    case 'goTo':
      return { ...state, round: clamp(action.round, state.lastRound), playing: false };
    case 'step':
      return { ...state, round: clamp(state.round + action.delta, state.lastRound), playing: false };
    case 'tick':
      // Auto-play stops by itself on the live round
      if (state.round >= state.lastRound) return { ...state, playing: false };
      return { ...state, round: state.round + 1, playing: state.round + 1 < state.lastRound };
    case 'togglePlay':
      if (state.playing) return { ...state, playing: false };
      // Playing from the live round restarts the replay from round 1
      return { ...state, round: state.round >= state.lastRound ? 1 : state.round, playing: state.lastRound > 1 };
    case 'sync': {
      // New results arrived: a viewer on the live round follows it; a viewer replaying stays where they are
      const following = state.round >= state.lastRound;
      return { ...state, lastRound: action.lastRound, round: following ? Math.max(action.lastRound, 1) : clamp(state.round, action.lastRound) };
    }
  }
}